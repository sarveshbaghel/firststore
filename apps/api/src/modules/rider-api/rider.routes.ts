import { setRoleAuthCookies, clearRoleAuthCookies } from '../../utils/cookies';
import crypto from 'crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { z } from 'zod';
import { emailSchema, ifscSchema, mandatoryReasonSchema, phoneSchema } from '@firststore/shared';
import { env } from '../../config/env';
import { requireRiderAuth } from '../../middleware/auth';
import { idempotencyGuard } from '../../middleware/idempotency';
import { validate } from '../../middleware/validate';
import { decryptSensitive, encryptSensitive } from '../../utils/crypto';
import { issueTokenPair, revokeRefreshToken, rotateRefreshToken } from '../../utils/tokens';
import { assertVerifiedFirebaseEmail, deleteFirebaseUserByUid, verifyFirebaseIdToken } from '../../utils/firebaseAuth';
import { RefreshToken } from '../../models/RefreshToken';
import { DeviceToken } from '../../models/DeviceToken';
import { registerDeviceToken, unregisterDeviceToken, sendPushToCustomer } from '../../services/pushNotifications';
import { withTransaction } from '../../utils/dbTx';
import { Order } from '../../models/Order';
import { Rider } from '../../models/Rider';
import { Store } from '../../models/Store';
import { CodLedgerEntry, RiderEarning, RiderOffer, SosIncident } from '../../models/RiderOps';
import { RiderShiftBooking } from '../../models/PartnerOps';
import { storageProvider } from '../../services/storageProvider';
import { getIO } from '../../realtime/socket';
import {
  assertTransition,
  constantTimeEqual,
  dispatchOrderToNextRider,
  getRiderConfig,
  haversineMeters,
} from '../../services/riderDispatch';
import { recordAudit } from '../../utils/audit';
import { Errors } from '../../utils/errors';

const router = Router();
const isDev = env.NODE_ENV !== 'production';

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

const sosLimiter = rateLimit({
  windowMs: 30 * 1000,
  max: 2,
  standardHeaders: true,
  legacyHeaders: false,
  message: { code: 'RATE_LIMITED', message: 'SOS already sent. Please wait 30 seconds.' },
});

function hashOtp(otp: string): string {
  return crypto.createHash('sha256').update(`${otp}:${env.JWT_ACCESS_SECRET}`).digest('hex');
}

function maskAccount(acc?: string): string | undefined {
  if (!acc) return undefined;
  const plain = decryptSensitive(acc);
  return plain.length <= 4 ? '****' : `****${plain.slice(-4)}`;
}

function getISTBounds(range: 'today' | 'week' | 'month'): Date {
  const now = new Date();
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffsetMs);
  const year = istNow.getUTCFullYear();
  const month = istNow.getUTCMonth();
  const date = istNow.getUTCDate();

  let startUtcMs: number;
  if (range === 'today') {
    startUtcMs = Date.UTC(year, month, date, 0, 0, 0) - istOffsetMs;
  } else if (range === 'week') {
    const day = istNow.getUTCDay(); // 0=Sun, 1=Mon
    const diffToMon = day === 0 ? 6 : day - 1;
    startUtcMs = Date.UTC(year, month, date - diffToMon, 0, 0, 0) - istOffsetMs;
  } else {
    startUtcMs = Date.UTC(year, month, 1, 0, 0, 0) - istOffsetMs;
  }
  return new Date(startUtcMs);
}

// Track last GPS DB write per rider (3s throttle)
const lastLocationWrite = new Map<string, number>();

/**
 * 3.1 Auth & Onboarding
 */
router.post(
  '/auth/send-otp',
  authLimiter,
  validate({ body: z.object({ phone: phoneSchema }) }),
  async (req, res, next) => {
    try {
      const { phone } = req.body;
      let rider = await Rider.findOne({ phone });
      const now = new Date();

      if (rider?.lastOtpSentAt && now.getTime() - rider.lastOtpSentAt.getTime() < 30_000) {
        return next(Errors.badRequest('Please wait 30 seconds before requesting another OTP'));
      }

      const windowStart = rider?.otpWindowStart;
      const inSameHour = windowStart && now.getTime() - windowStart.getTime() < 3600_000;
      if (rider && inSameHour && (rider.otpSentCount || 0) >= 5) {
        return next(Errors.badRequest('Maximum 5 OTP requests per hour reached. Try again later.'));
      }

      const otp = isDev ? '123456' : String(Math.floor(100000 + Math.random() * 900000));
      const otpHash = hashOtp(otp);

      if (!rider) {
        const count = await Rider.countDocuments();
        rider = await Rider.create({
          riderCode: `RDR-${100001 + count}`,
          name: `Rider ${phone.slice(-4)}`,
          phone,
          city: 'Jaipur',
          status: 'pending_kyc',
          otpHash,
          otpExpiresAt: new Date(now.getTime() + 5 * 60_000),
          otpAttempts: 0,
          otpSentCount: 1,
          otpWindowStart: now,
          lastOtpSentAt: now,
        });
      } else {
        rider.otpHash = otpHash;
        rider.otpExpiresAt = new Date(now.getTime() + 5 * 60_000);
        rider.otpAttempts = 0;
        rider.otpSentCount = inSameHour ? (rider.otpSentCount || 0) + 1 : 1;
        rider.otpWindowStart = inSameHour ? rider.otpWindowStart : now;
        rider.lastOtpSentAt = now;
        await rider.save();
      }

      res.json({ sent: true, ...(isDev ? { devOtp: otp } : {}) });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/login',
  authLimiter,
  validate({
    body: z.object({
      phone: phoneSchema,
      otp: z.string().regex(/^\d{6}$/, 'Enter 6-digit OTP'),
    }),
  }),
  async (req, res, next) => {
    try {
      const { phone, otp } = req.body;
      let rider = await Rider.findOne({ phone });
      const now = new Date();

      if (!rider) {
        if (!isDev || otp !== '123456') {
          return next(Errors.unauthorized('Invalid OTP. Please request a new OTP.'));
        }
        const count = await Rider.countDocuments();
        rider = await Rider.create({
          riderCode: `RDR-${100001 + count}`,
          name: `Rider ${phone.slice(-4)}`,
          phone,
          city: 'Jaipur',
          status: 'pending_kyc',
        });
      } else {
        if (rider.otpLockedUntil && rider.otpLockedUntil > now) {
          const mins = Math.ceil((rider.otpLockedUntil.getTime() - now.getTime()) / 60_000);
          return next(Errors.forbidden(`Account locked due to 5 failed OTP attempts. Try again in ${mins} min.`));
        }

        const devBypass = isDev && otp === '123456';
        const validHash =
          rider.otpHash &&
          rider.otpExpiresAt &&
          rider.otpExpiresAt > now &&
          constantTimeEqual(hashOtp(otp), rider.otpHash);

        if (!devBypass && !validHash) {
          rider.otpAttempts = (rider.otpAttempts || 0) + 1;
          if (rider.otpAttempts >= 5) {
            rider.otpLockedUntil = new Date(now.getTime() + 15 * 60_000);
          }
          await rider.save();
          return next(Errors.unauthorized('Invalid or expired OTP'));
        }
      }

      if (['blocked', 'left'].includes(rider.status)) {
        return next(
          Errors.forbidden(
            rider.blockReason || rider.statusReason || `Your rider account is ${rider.status}. Contact support.`
          )
        );
      }

      rider.otpAttempts = 0;
      rider.otpLockedUntil = undefined;
      rider.otpHash = undefined;
      await rider.save();

      const { accessToken: token, refreshToken } = await issueTokenPair(rider.id, 'rider', {
        id: rider.id,
        phone: rider.phone,
        name: rider.name,
        riderCode: rider.riderCode,
        type: 'rider',
      });

      await recordAudit({
        actorId: rider.id,
        actorName: rider.name,
        actorRole: 'rider',
        event: 'rider_login',
        objectType: 'Rider',
        objectId: rider.id,
        req,
      });

      setRoleAuthCookies(res, 'rider', { accessToken: token, refreshToken });
      res.json({
        accessToken: token,
        refreshToken,
        rider: {
          id: rider.id,
          riderCode: rider.riderCode,
          name: rider.name,
          phone: rider.phone,
          city: rider.city,
          status: rider.status,
          statusReason: rider.statusReason,
          isOnline: rider.isOnline,
          cashHeld: rider.cashHeld,
          rating: rider.rating,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/refresh',
  authLimiter,
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken, 'rider', async (id) => {
        const rider = await Rider.findById(id).lean();
        if (!rider || ['blocked', 'left'].includes(rider.status)) return null;
        return {
          id: rider._id.toString(),
          phone: rider.phone,
          name: rider.name,
          riderCode: rider.riderCode,
          type: 'rider',
        };
      });
      setRoleAuthCookies(res, 'rider', tokens);
      res.json(tokens);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/firebase',
  authLimiter,
  validate({ body: z.object({ idToken: z.string().min(20) }) }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      assertVerifiedFirebaseEmail(fb);
      const orClauses: Record<string, unknown>[] = [{ firebaseUid: fb.uid }];
      if (fb.email) orClauses.push({ email: fb.email });
      if (fb.phone) orClauses.push({ phone: fb.phone });

      const rider = await Rider.findOne({ $or: orClauses });
      if (!rider) {
        return next(Errors.notFound('Rider account not found. Please sign up first.'));
      }

      if (['blocked', 'left'].includes(rider.status)) {
        return next(
          Errors.forbidden(
            rider.blockReason || rider.statusReason || `Your rider account is ${rider.status}. Contact support.`
          )
        );
      }

      if (!rider.firebaseUid) rider.firebaseUid = fb.uid;
      if (!rider.email && fb.email) rider.email = fb.email;
      await rider.save();

      const { accessToken: token, refreshToken } = await issueTokenPair(rider.id, 'rider', {
        id: rider.id,
        phone: rider.phone,
        name: rider.name,
        riderCode: rider.riderCode,
        type: 'rider',
      });

      setRoleAuthCookies(res, 'rider', { accessToken: token, refreshToken });
      res.json({
        accessToken: token,
        refreshToken,
        rider: {
          id: rider.id,
          riderCode: rider.riderCode,
          name: rider.name,
          phone: rider.phone,
          city: rider.city,
          status: rider.status,
          statusReason: rider.statusReason,
          isOnline: rider.isOnline,
          cashHeld: rider.cashHeld,
          rating: rider.rating,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/signup',
  authLimiter,
  validate({
    body: z.object({
      idToken: z.string().min(20),
      name: z.string().trim().min(2).max(80),
      phone: phoneSchema,
      city: z.string().trim().min(2).max(60),
      vehicleType: z.enum(['bike', 'scooter', 'bicycle', 'ev']),
      consentGiven: z.literal(true),
    }),
  }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      assertVerifiedFirebaseEmail(fb);
      const verifiedPhone = fb.phone || req.body.phone;
      const orClauses: Record<string, unknown>[] = [{ firebaseUid: fb.uid }, { phone: verifiedPhone }];
      if (fb.email) orClauses.push({ email: fb.email });

      const existing = await Rider.findOne({ $or: orClauses });
      if (existing) {
        return next(Errors.conflict('A rider account already exists. Please log in.'));
      }

      const count = await Rider.countDocuments();
      const rider = await Rider.create({
        riderCode: `RDR-${100001 + count}`,
        name: req.body.name,
        phone: verifiedPhone,
        email: fb.email,
        firebaseUid: fb.uid,
        city: req.body.city,
        vehicleType: req.body.vehicleType,
        status: 'pending_kyc',
      });

      const { accessToken: token, refreshToken } = await issueTokenPair(rider.id, 'rider', {
        id: rider.id,
        phone: rider.phone,
        name: rider.name,
        riderCode: rider.riderCode,
        type: 'rider',
      });

      setRoleAuthCookies(res, 'rider', { accessToken: token, refreshToken });
      res.status(201).json({
        accessToken: token,
        refreshToken,
        rider: {
          id: rider.id,
          riderCode: rider.riderCode,
          name: rider.name,
          phone: rider.phone,
          city: rider.city,
          status: rider.status,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/auth/logout', requireRiderAuth, async (req, res, next) => {
  try {
    clearRoleAuthCookies(res, 'rider');
    if (typeof req.body?.refreshToken === 'string') {
      await revokeRefreshToken(req.body.refreshToken);
    }
    const rider = await Rider.findById(req.rider!.id);
    if (rider && !rider.onDeliveryOrderId) {
      rider.isOnline = false;
      rider.availability = 'offline';
      await rider.save();
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/onboarding',
  requireRiderAuth,
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(80),
      city: z.string().trim().min(2).max(60),
      vehicleType: z.enum(['bike', 'scooter', 'bicycle', 'ev']),
      vehicleNumber: z.string().trim().max(20).optional(),
      bankAccount: z.string().trim().min(6).max(24).optional(),
      bankIfsc: ifscSchema.optional(),
      upiId: z.string().trim().max(60).optional(),
      documents: z
        .array(
          z.object({
            type: z.enum(['id_proof', 'driving_licence', 'vehicle_rc', 'insurance', 'selfie']),
            url: z.string().min(5),
            expiryDate: z.string().optional(),
          })
        )
        .min(1),
    }),
  }),
  async (req, res, next) => {
    try {
      const rider = await Rider.findById(req.rider!.id);
      if (!rider) return next(Errors.notFound('Rider'));

      // Validate uploaded data-URLs or URLs (MIME, max 5MB, and reject tiny/blank placeholders)
      for (const doc of req.body.documents) {
        if (doc.url.startsWith('data:')) {
          const match = /^data:(image\/(jpeg|jpg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/i.exec(doc.url);
          if (!match) {
            return next(Errors.badRequest('This file type is not supported. Use JPG, PNG, or PDF.'));
          }
          const b64 = match[3] || '';
          const sizeBytes = Math.ceil((b64.length * 3) / 4);
          if (sizeBytes < 256) {
            return next(Errors.badRequest(`Please upload a real document image for ${doc.type.replace('_', ' ')}.`));
          }
          if (sizeBytes > 5 * 1024 * 1024) {
            return next(Errors.badRequest('File is too large (max 5 MB).'));
          }
        }
      }

      const requiredDocTypes: Array<'id_proof' | 'driving_licence' | 'vehicle_rc' | 'insurance' | 'selfie'> =
        req.body.vehicleType === 'bicycle'
          ? ['id_proof', 'selfie']
          : ['id_proof', 'driving_licence', 'vehicle_rc', 'insurance', 'selfie'];

      // Idempotent merge: only replace missing or rejected docs
      const existingMap = new Map(rider.documents.map((d) => [d.type, d]));
      for (const incoming of req.body.documents) {
        const cur = existingMap.get(incoming.type);
        if (!cur || cur.status === 'rejected' || cur.status === 'pending') {
          existingMap.set(incoming.type, {
            type: incoming.type,
            url: encryptSensitive(incoming.url),
            status: 'pending',
            rejectReason: undefined,
            expiryDate: incoming.expiryDate ? new Date(incoming.expiryDate) : undefined,
          });
        }
      }

      const missingDocs = requiredDocTypes.filter((dt) => {
        const entry = existingMap.get(dt);
        return !entry || !entry.url || entry.status === 'rejected';
      });
      if (missingDocs.length > 0) {
        return next(
          Errors.badRequest(
            `Missing required KYC documents: ${missingDocs.map((d) => d.replace('_', ' ')).join(', ')}`
          )
        );
      }

      rider.name = req.body.name;
      rider.city = req.body.city;
      rider.vehicleType = req.body.vehicleType;
      if (req.body.vehicleNumber) rider.vehicleNumber = req.body.vehicleNumber.toUpperCase();
      if (req.body.bankAccount) rider.bankAccount = encryptSensitive(req.body.bankAccount);
      if (req.body.bankIfsc) rider.bankIfsc = req.body.bankIfsc;
      if (req.body.upiId) rider.upiId = req.body.upiId;
      rider.documents = Array.from(existingMap.values()) as typeof rider.documents;
      rider.status = 'under_review';
      rider.statusReason = undefined;
      await rider.save();

      res.json({
        rider: {
          id: rider.id,
          status: rider.status,
          documents: rider.documents.map((d) => ({
            type: d.type,
            status: d.status,
            rejectReason: d.rejectReason,
            expiryDate: d.expiryDate,
            hasFile: Boolean(d.url),
          })),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/me', requireRiderAuth, async (req, res, next) => {
  try {
    const rider = await Rider.findById(req.rider!.id).lean();
    if (!rider) return next(Errors.notFound('Rider'));

    const cfg = await getRiderConfig();
    const todayStart = getISTBounds('today');
    const todayEarningsAgg = await RiderEarning.aggregate([
      { $match: { riderId: rider._id, createdAt: { $gte: todayStart } } },
      { $group: { _id: null, total: { $sum: '$total' }, count: { $sum: 1 } } },
    ]);

    const approvedSelfie = rider.documents.find((d) => d.type === 'selfie' && d.status === 'approved' && d.url);
    const photoUrl = approvedSelfie?.url ? decryptSensitive(approvedSelfie.url) : null;

    res.json({
      rider: {
        id: rider._id.toString(),
        riderCode: rider.riderCode,
        name: rider.name,
        phone: rider.phone,
        email: rider.email || null,
        photoUrl,
        city: rider.city,
        vehicleType: rider.vehicleType,
        vehicleNumber: rider.vehicleNumber,
        status: rider.status,
        statusReason: rider.statusReason || rider.blockReason,
        isOnline: rider.isOnline,
        availability: rider.availability,
        onDeliveryOrderId: rider.onDeliveryOrderId?.toString() || null,
        rating: rider.rating,
        deliveriesCount: rider.deliveriesCount,
        acceptanceRate: rider.acceptanceRate,
        cashHeld: rider.cashHeld,
        codLimit: cfg.codLimit,
        codWarnPercent: cfg.codWarnPercent,
        payout: {
          bankAccount: maskAccount(rider.bankAccount),
          bankIfsc: rider.bankIfsc,
          upiId: rider.upiId,
        },
        documents: rider.documents.map((d) => ({
          type: d.type,
          status: d.status,
          rejectReason: d.rejectReason,
          expiryDate: d.expiryDate,
          hasFile: Boolean(d.url),
        })),
        locationUpdatedAt: rider.locationUpdatedAt,
        todayStats: {
          earnings: todayEarningsAgg[0]?.total ?? 0,
          deliveries: todayEarningsAgg[0]?.count ?? 0,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/profile',
  requireRiderAuth,
  validate({
    body: z.object({
      city: z.string().trim().min(2).max(60).optional(),
      upiId: z.string().trim().max(60).optional(),
      bankAccount: z.string().trim().min(6).max(24).optional(),
      bankIfsc: ifscSchema.optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const rider = await Rider.findById(req.rider!.id);
      if (!rider) return next(Errors.notFound('Rider'));

      if (req.body.city !== undefined) rider.city = req.body.city;
      if (req.body.upiId !== undefined) rider.upiId = req.body.upiId;
      if (req.body.bankAccount !== undefined) rider.bankAccount = encryptSensitive(req.body.bankAccount);
      if (req.body.bankIfsc !== undefined) rider.bankIfsc = req.body.bankIfsc;
      await rider.save();

      res.json({
        rider: {
          id: rider.id,
          city: rider.city,
          payout: {
            bankAccount: maskAccount(rider.bankAccount),
            bankIfsc: rider.bankIfsc,
            upiId: rider.upiId,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * 3.2 Availability & Live GPS
 */
router.post(
  '/availability',
  requireRiderAuth,
  validate({
    body: z.object({
      online: z.boolean(),
      force: z.boolean().optional(),
      location: z
        .object({
          lat: z.number().min(-90).max(90),
          lng: z.number().min(-180).max(180),
          accuracy: z.number().min(0).optional(),
        })
        .optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const rider = await Rider.findById(req.rider!.id);
      if (!rider) return next(Errors.notFound('Rider'));
      const cfg = await getRiderConfig();

      if (req.body.online) {
        if (!['approved', 'active'].includes(rider.status)) {
          return next(
            Errors.forbidden(
              `Cannot go online while account status is '${rider.status}'. Complete KYC approval first.`
            )
          );
        }
        const expiredDoc = rider.documents.find(
          (d) => d.expiryDate && new Date(d.expiryDate) < new Date()
        );
        if (expiredDoc) {
          return next(
            Errors.badRequest(`Your ${expiredDoc.type.replace('_', ' ')} has expired. Please re-upload.`)
          );
        }
        if (rider.cashHeld >= cfg.codLimit) {
          return next(
            Errors.badRequest(
              `COD cash limit of ₹${cfg.codLimit} reached (₹${rider.cashHeld} held). Deposit cash to go online.`
            )
          );
        }

        if (req.body.location) {
          rider.location = {
            type: 'Point',
            coordinates: [req.body.location.lng, req.body.location.lat],
          };
          rider.locationUpdatedAt = new Date();
          rider.lastLocationAt = new Date();
        } else if (
          !rider.locationUpdatedAt ||
          Date.now() - rider.locationUpdatedAt.getTime() > cfg.locationStaleSeconds * 1000
        ) {
          return next(Errors.badRequest('Fresh GPS location (within 60s) is required to go online.'));
        }

        rider.isOnline = true;
        rider.availability = rider.onDeliveryOrderId ? 'on_delivery' : 'online';
        rider.lastHeartbeatAt = new Date();
      } else {
        if (rider.onDeliveryOrderId && !req.body.force) {
          return next(
            Errors.conflict('Cannot go offline during an active delivery. Complete or fail the delivery first.')
          );
        }
        if (rider.onDeliveryOrderId && req.body.force) {
          getIO()?.to('admin').emit('rider:forced_offline', {
            riderId: rider.id,
            name: rider.name,
            orderId: rider.onDeliveryOrderId.toString(),
          });
        }
        rider.isOnline = false;
        rider.availability = 'offline';
      }

      await rider.save();

      await recordAudit({
        actorId: rider.id,
        actorName: rider.name,
        actorRole: 'rider',
        event: req.body.online ? 'rider_online' : 'rider_offline',
        objectType: 'Rider',
        objectId: rider.id,
        after: { isOnline: rider.isOnline, availability: rider.availability },
        req,
      });

      res.json({ isOnline: rider.isOnline, availability: rider.availability });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/location',
  requireRiderAuth,
  validate({
    body: z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      accuracy: z.number().min(0).max(5000).optional(),
      heading: z.number().min(0).max(360).optional(),
      speed: z.number().min(0).max(200).optional(),
      batteryPct: z.number().min(0).max(100).optional(),
      ts: z.number().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { lat, lng, accuracy, heading, ts } = req.body;
      if (accuracy !== undefined && accuracy > 100) {
        return next(Errors.badRequest('GPS accuracy too low (>100m)'));
      }
      if (ts !== undefined && Math.abs(Date.now() - ts) > 2 * 60_000) {
        return next(Errors.badRequest('Location timestamp skewed by more than 2 minutes'));
      }

      const riderId = req.rider!.id;
      const nowMs = Date.now();
      const prevMs = lastLocationWrite.get(riderId) || 0;
      if (nowMs - prevMs < 3000) {
        res.status(202).json({ accepted: true, throttled: true });
        return;
      }
      lastLocationWrite.set(riderId, nowMs);

      const rider = await Rider.findByIdAndUpdate(
        riderId,
        {
          $set: {
            location: { type: 'Point', coordinates: [lng, lat] },
            locationUpdatedAt: new Date(),
            lastLocationAt: new Date(),
            lastHeartbeatAt: new Date(),
          },
        },
        { new: true }
      ).lean();

      if (rider?.onDeliveryOrderId) {
        const payload = {
          orderId: rider.onDeliveryOrderId.toString(),
          riderId,
          lat,
          lng,
          heading: heading ?? 0,
          ts: nowMs,
        };
        getIO()?.to(`order:${rider.onDeliveryOrderId.toString()}`).emit('rider:location', payload);
        getIO()?.to('admin').emit('rider:location', payload);
      }

      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * 3.3 Dispatch & Offers
 */
router.get('/offers', requireRiderAuth, async (req, res, next) => {
  try {
    const now = new Date();
    const offers = await RiderOffer.find({
      riderId: req.rider!.id,
      status: 'pending',
      expiresAt: { $gt: now },
    })
      .populate({
        path: 'orderId',
        select: 'orderNumber storeId deliveryAddress items bill paymentMode',
        populate: { path: 'storeId', select: 'name address location' },
      })
      .sort({ createdAt: -1 })
      .lean();

    const formatted = offers.map((o: any) => ({
      offerId: o._id.toString(),
      orderId: o.orderId?._id?.toString(),
      orderNumber: o.orderId?.orderNumber,
      storeName: o.orderId?.storeId?.name,
      storeAddress: o.orderId?.storeId?.address,
      distanceToStoreKm: o.distanceToStoreKm,
      dropArea: o.orderId?.deliveryAddress?.street || o.orderId?.deliveryAddress?.city,
      itemCount: o.orderId?.items?.reduce((s: number, i: any) => s + i.qty, 0) ?? 0,
      paymentMode: o.orderId?.paymentMode,
      codAmount: o.orderId?.paymentMode === 'cod' ? o.orderId?.bill?.grandTotal ?? 0 : 0,
      payoutEstimate: o.payout,
      expiresAt: o.expiresAt,
    }));

    res.json({ items: formatted });
  } catch (err) {
    next(err);
  }
});

router.get('/active-delivery', requireRiderAuth, async (req, res, next) => {
  try {
    const rider = await Rider.findById(req.rider!.id).lean();
    if (!rider?.onDeliveryOrderId) {
      res.json({ order: null });
      return;
    }

    const order = await Order.findById(rider.onDeliveryOrderId)
      .select('-handoverCode -deliveryOtp')
      .populate('storeId', 'name address phone location')
      .lean();

    if (!order) {
      res.json({ order: null });
      return;
    }

    let step = 'go_to_store';
    if (order.status === 'rider_assigned' && order.arrivedStoreAt) step = 'enter_handover';
    else if (order.status === 'picked_up' || order.status === 'out_for_delivery') {
      step = order.arrivedCustomerAt ? 'enter_delivery_otp' : 'go_to_customer';
    } else if (order.status === 'delivered' || order.status === 'delivery_failed') {
      step = order.status;
    }

    res.json({
      order,
      step,
      codAmountDue: order.paymentMode === 'cod' ? order.bill.grandTotal : 0,
      handoverAttemptsRemaining: Math.max(0, 5 - (order.handoverAttempts || 0)),
      deliveryOtpAttemptsRemaining: Math.max(0, 5 - (order.deliveryOtpAttempts || 0)),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:orderId/accept', requireRiderAuth, async (req, res, next) => {
  try {
    const riderId = req.rider!.id;
    const orderId = String(req.params.orderId);
    const rider = await Rider.findById(riderId);
    if (!rider || !['approved', 'active'].includes(rider.status)) {
      return next(Errors.forbidden('Rider not approved'));
    }
    if (rider.onDeliveryOrderId) {
      return next(Errors.conflict('You already have an active delivery'));
    }

    const now = new Date();
    const offer = await RiderOffer.findOneAndUpdate(
      { orderId, riderId, status: 'pending', expiresAt: { $gt: now } },
      { $set: { status: 'accepted' } },
      { new: true }
    );
    if (!offer) {
      return next(Errors.conflict('Offer has expired or is no longer available'));
    }

    const order = await Order.findOneAndUpdate(
      { _id: orderId, status: 'packed', riderId: { $in: [null, undefined] } },
      {
        $set: {
          riderId: rider._id,
          riderSnapshot: {
            name: rider.name,
            phone: rider.phone,
            vehicleNumber: rider.vehicleNumber,
          },
          status: 'rider_assigned',
          dispatchFailed: false,
        },
        $push: {
          timeline: {
            status: 'rider_assigned',
            actor: rider.name,
            actorId: rider.id,
            at: new Date(),
          },
        },
      },
      { new: true }
    ).select('-handoverCode -deliveryOtp');

    if (!order) {
      await RiderOffer.updateOne({ _id: offer._id }, { $set: { status: 'cancelled' } });
      return next(Errors.conflict('Order was already assigned to another rider'));
    }

    await RiderOffer.updateMany(
      { orderId, _id: { $ne: offer._id }, status: 'pending' },
      { $set: { status: 'cancelled' } }
    );

    rider.onDeliveryOrderId = order._id as mongoose.Types.ObjectId;
    rider.availability = 'on_delivery';
    rider.offersReceived = (rider.offersReceived || 0) + 1;
    rider.offersAccepted = (rider.offersAccepted || 0) + 1;
    rider.acceptanceRate = Math.round((rider.offersAccepted / rider.offersReceived) * 100);
    await rider.save();

    getIO()?.to(`order:${order.id}`).emit('order:status', { status: 'rider_assigned' });
    getIO()?.to(`order:${order.id}`).emit('order:updated', { orderId: order.id, status: 'rider_assigned' });
    getIO()?.to(`store:${order.storeId.toString()}`).emit('order:updated', { orderId: order.id, status: 'rider_assigned' });
    getIO()?.to('admin').emit('order:updated', { orderId: order.id, status: 'rider_assigned' });
    if (order.customerId) {
      sendPushToCustomer(order.customerId.toString(), {
        title: `Rider assigned for #${order.orderNumber}`,
        body: `${rider.name} is heading to the store.`,
        orderId: order.id,
        status: 'rider_assigned',
      }).catch(() => {});
    }

    await recordAudit({
      actorId: rider.id,
      actorName: rider.name,
      actorRole: 'rider',
      event: 'rider_accept_order',
      objectType: 'Order',
      objectId: order.id,
      req,
    });

    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/orders/:orderId/decline',
  requireRiderAuth,
  validate({ body: z.object({ reason: z.string().max(200).optional() }) }),
  async (req, res, next) => {
    try {
      const orderId = String(req.params.orderId);
      const riderId = req.rider!.id;
      const offer = await RiderOffer.findOneAndUpdate(
        { orderId, riderId, status: 'pending' },
        { $set: { status: 'declined', declineReason: req.body.reason } },
        { new: true }
      );
      if (!offer) return next(Errors.notFound('Offer'));

      const rider = await Rider.findById(riderId);
      if (rider) {
        rider.offersReceived = (rider.offersReceived || 0) + 1;
        rider.acceptanceRate = Math.round(((rider.offersAccepted || 0) / rider.offersReceived) * 100);
        await rider.save();
      }

      await dispatchOrderToNextRider(orderId);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * 3.4 Delivery State Machine
 */
router.post('/orders/:orderId/arrived-store', requireRiderAuth, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) return next(Errors.notFound('Order'));
    if (order.riderId?.toString() !== req.rider!.id) return next(Errors.forbidden());

    if (order.arrivedStoreAt || ['picked_up', 'out_for_delivery', 'delivered'].includes(order.status)) {
      res.json({ order: { id: order.id, status: order.status, arrivedStoreAt: order.arrivedStoreAt } });
      return;
    }

    assertTransition(order.status, 'arrived_store', 'rider');
    order.arrivedStoreAt = new Date();
    order.timeline.push({
      status: 'arrived_store',
      actor: req.rider!.name,
      actorId: req.rider!.id,
      at: new Date(),
    });
    await order.save();

    getIO()?.to(`store:${order.storeId.toString()}`).emit('rider:arrived_store', { orderId: order.id });
    res.json({ order: { id: order.id, status: order.status, arrivedStoreAt: order.arrivedStoreAt } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/orders/:orderId/pickup',
  requireRiderAuth,
  validate({ body: z.object({ handoverCode: z.string().regex(/^\d{4}$/, 'Enter 4-digit handover code') }) }),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.orderId);
      if (!order) return next(Errors.notFound('Order'));
      if (order.riderId?.toString() !== req.rider!.id) return next(Errors.forbidden());

      if (['picked_up', 'out_for_delivery', 'delivered'].includes(order.status)) {
        res.json({ status: order.status });
        return;
      }

      if ((order.handoverAttempts || 0) >= 5) {
        return next(Errors.forbidden('Handover locked after 5 wrong attempts. Contact store/admin.'));
      }

      assertTransition(order.status, 'picked_up', 'rider');

      if (!constantTimeEqual(req.body.handoverCode, order.handoverCode)) {
        order.handoverAttempts = (order.handoverAttempts || 0) + 1;
        await order.save();
        if (order.handoverAttempts >= 5) {
          getIO()?.to(`store:${order.storeId.toString()}`).emit('order:handover_locked', { orderId: order.id });
          getIO()?.to('admin').emit('order:handover_locked', { orderId: order.id });
        }
        return next(
          Errors.badRequest(
            `Incorrect handover code (${Math.max(0, 5 - order.handoverAttempts)} attempts left)`
          )
        );
      }

      order.status = 'out_for_delivery';
      order.timeline.push(
        { status: 'picked_up', actor: req.rider!.name, actorId: req.rider!.id, at: new Date() },
        { status: 'out_for_delivery', actor: req.rider!.name, actorId: req.rider!.id, at: new Date() }
      );
      await order.save();

      getIO()?.to(`order:${order.id}`).emit('order:status', { status: 'out_for_delivery' });
      getIO()?.to(`order:${order.id}`).emit('order:updated', { orderId: order.id, status: 'out_for_delivery' });
      getIO()?.to('admin').emit('order:updated', { orderId: order.id, status: 'out_for_delivery' });
      if (order.customerId) {
        sendPushToCustomer(order.customerId.toString(), {
          title: `Order #${order.orderNumber} is out for delivery`,
          body: `Share delivery OTP ${order.deliveryOtp} on arrival.`,
          orderId: order.id,
          status: 'out_for_delivery',
        }).catch(() => {});
      }

      res.json({ status: order.status });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/orders/:orderId/arrived-customer',
  requireRiderAuth,
  validate({
    body: z.object({
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      override: z.boolean().optional(),
      reason: z.string().min(3).max(300).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.orderId);
      if (!order) return next(Errors.notFound('Order'));
      if (order.riderId?.toString() !== req.rider!.id) return next(Errors.forbidden());

      if (order.arrivedCustomerAt || order.status === 'delivered') {
        res.json({ arrivedCustomerAt: order.arrivedCustomerAt });
        return;
      }

      assertTransition(order.status, 'arrived_customer', 'rider');

      const cfg = await getRiderConfig();
      const dist = Math.round(
        haversineMeters(req.body.lat, req.body.lng, order.deliveryAddress.lat, order.deliveryAddress.lng)
      );

      if (dist > cfg.geofenceMeters && !req.body.override) {
        res.status(422).json({
          code: 'OUTSIDE_GEOFENCE',
          message: `You are ${dist}m away from the customer drop pin (must be within ${cfg.geofenceMeters}m).`,
          distanceMeters: dist,
          geofenceMeters: cfg.geofenceMeters,
        });
        return;
      }

      if (req.body.override) {
        order.geofenceOverride = { used: true, reason: req.body.reason || 'Poor GPS signal', distance: dist };
        getIO()?.to('admin').emit('order:geofence_override', {
          orderId: order.id,
          riderId: req.rider!.id,
          distance: dist,
        });
      }

      order.arrivedCustomerAt = new Date();
      order.timeline.push({
        status: 'arrived_customer',
        actor: req.rider!.name,
        actorId: req.rider!.id,
        meta: { distanceMeters: dist, override: Boolean(req.body.override) },
        at: new Date(),
      });
      await order.save();

      res.json({ arrivedCustomerAt: order.arrivedCustomerAt, distanceMeters: dist });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/orders/:orderId/deliver',
  requireRiderAuth,
  validate({
    body: z.object({
      deliveryOtp: z.string().regex(/^\d{4}$/, 'Enter 4-digit delivery OTP'),
      codAmount: z.number().min(0).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.orderId);
      if (!order) return next(Errors.notFound('Order'));
      if (order.riderId?.toString() !== req.rider!.id) return next(Errors.forbidden());

      if (order.status === 'delivered') {
        res.json({ status: 'delivered', deliveredAt: order.deliveredAt });
        return;
      }

      if (!order.arrivedCustomerAt) {
        return next(Errors.badRequest('Mark arrived at customer location first'));
      }
      if ((order.deliveryOtpAttempts || 0) >= 5) {
        return next(Errors.forbidden('Delivery OTP locked after 5 wrong attempts. Contact Admin.'));
      }

      assertTransition(order.status, 'delivered', 'rider');

      if (!constantTimeEqual(req.body.deliveryOtp, order.deliveryOtp)) {
        order.deliveryOtpAttempts = (order.deliveryOtpAttempts || 0) + 1;
        await order.save();
        if (order.deliveryOtpAttempts >= 5) {
          getIO()?.to('admin').emit('order:delivery_otp_locked', { orderId: order.id });
        }
        return next(
          Errors.badRequest(
            `Incorrect delivery OTP (${Math.max(0, 5 - order.deliveryOtpAttempts)} attempts left)`
          )
        );
      }

      if (order.paymentMode === 'cod') {
        if (req.body.codAmount !== order.bill.grandTotal) {
          return next(
            Errors.badRequest(`COD amount collected must equal ₹${order.bill.grandTotal}`)
          );
        }
      }

      const rider = await Rider.findById(req.rider!.id);
      if (!rider) return next(Errors.notFound('Rider'));
      const cfg = await getRiderConfig();
      const store = await Store.findById(order.storeId).lean();
      const distKm = store
        ? haversineMeters(
            store.location.coordinates[1],
            store.location.coordinates[0],
            order.deliveryAddress.lat,
            order.deliveryAddress.lng
          ) / 1000
        : 2;
      const deliveryFee = Math.round(cfg.payout.base + distKm * cfg.payout.perKm);
      const tip = cfg.payout.tipPassThrough ? order.bill.tip || 0 : 0;

      order.status = 'delivered';
      order.deliveredAt = new Date();
      order.paymentStatus = 'paid';
      if (order.paymentMode === 'cod') order.codCollected = order.bill.grandTotal;
      order.timeline.push({
        status: 'delivered',
        actor: rider.name,
        actorId: rider.id,
        at: new Date(),
      });

      await withTransaction(async (session) => {
        const opts = session ? { session } : {};
        await order.save(opts);

        if (order.paymentMode === 'cod') {
          rider.cashHeld = (rider.cashHeld || 0) + order.bill.grandTotal;
          await CodLedgerEntry.create(
            [
              {
                riderId: rider._id,
                type: 'collected',
                orderId: order._id,
                amount: order.bill.grandTotal,
                balanceAfter: rider.cashHeld,
                note: `COD collected for ${order.orderNumber}`,
              },
            ],
            opts
          );
        }

        await RiderEarning.create(
          [
            {
              riderId: rider._id,
              orderId: order._id,
              deliveryFee,
              tip,
              incentive: 0,
              total: deliveryFee + tip,
              status: 'pending',
            },
          ],
          opts
        );

        rider.deliveriesCount = (rider.deliveriesCount || 0) + 1;
        rider.onDeliveryOrderId = undefined;
        rider.availability = rider.isOnline ? 'online' : 'offline';
        await rider.save(opts);
      });

      getIO()?.to(`order:${order.id}`).emit('order:status', { status: 'delivered' });
      getIO()?.to(`order:${order.id}`).emit('order:updated', { orderId: order.id, status: 'delivered' });
      getIO()?.to('admin').emit('order:updated', { orderId: order.id, status: 'delivered' });
      if (order.customerId) {
        sendPushToCustomer(order.customerId.toString(), {
          title: `Order #${order.orderNumber} delivered`,
          body: 'Thank you for ordering with FirstStore.',
          orderId: order.id,
          status: 'delivered',
        }).catch(() => {});
      }

      await recordAudit({
        actorId: rider.id,
        actorName: rider.name,
        actorRole: 'rider',
        event: 'rider_deliver_order',
        objectType: 'Order',
        objectId: order.id,
        after: { codCollected: order.codCollected, cashHeld: rider.cashHeld },
        req,
      });

      res.json({ status: 'delivered', deliveredAt: order.deliveredAt, earning: deliveryFee + tip });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/orders/:orderId/fail',
  requireRiderAuth,
  validate({
    body: z.object({
      reason: z.enum(['customer_unreachable', 'wrong_address', 'customer_refused', 'damaged_in_transit']),
      note: mandatoryReasonSchema,
    }),
  }),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.orderId);
      if (!order) return next(Errors.notFound('Order'));
      if (order.riderId?.toString() !== req.rider!.id) return next(Errors.forbidden());

      if (order.status === 'delivery_failed') {
        res.json({ status: 'delivery_failed' });
        return;
      }

      if (!order.arrivedCustomerAt) {
        return next(Errors.badRequest('Must arrive at customer location before marking delivery failed'));
      }

      assertTransition(order.status, 'delivery_failed', 'rider');

      order.status = 'delivery_failed';
      order.deliveryFailure = { reason: req.body.reason, note: req.body.note, at: new Date() };
      order.notes.push({
        author: `${req.rider!.name} (rider)`,
        text: `Return to store required — ${req.body.reason}: ${req.body.note}`,
        at: new Date(),
      });
      order.timeline.push({
        status: 'delivery_failed',
        actor: req.rider!.name,
        actorId: req.rider!.id,
        reason: req.body.reason,
        at: new Date(),
      });
      await order.save();

      const rider = await Rider.findById(req.rider!.id);
      if (rider) {
        rider.onDeliveryOrderId = undefined;
        rider.availability = rider.isOnline ? 'online' : 'offline';
        await rider.save();
      }

      getIO()?.to(`order:${order.id}`).emit('order:status', { status: 'delivery_failed' });
      getIO()?.to(`store:${order.storeId.toString()}`).emit('order:return_to_store', { orderId: order.id });
      getIO()?.to('admin').emit('order:updated', { orderId: order.id, status: 'delivery_failed' });

      res.json({ status: 'delivery_failed' });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * 3.5 Earnings, COD & SOS
 */
router.get('/earnings', requireRiderAuth, async (req, res, next) => {
  try {
    const range = (req.query.range === 'week' || req.query.range === 'month' ? req.query.range : 'today') as
      | 'today'
      | 'week'
      | 'month';
    const since = getISTBounds(range);
    const items = await RiderEarning.find({ riderId: req.rider!.id, createdAt: { $gte: since } })
      .populate('orderId', 'orderNumber createdAt')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    const totals = items.reduce(
      (acc, e) => ({
        deliveryFee: acc.deliveryFee + e.deliveryFee,
        tip: acc.tip + e.tip,
        incentive: acc.incentive + e.incentive,
        total: acc.total + e.total,
        tripCount: acc.tripCount + 1,
      }),
      { deliveryFee: 0, tip: 0, incentive: 0, total: 0, tripCount: 0 }
    );

    res.json({ range, totals, items });
  } catch (err) {
    next(err);
  }
});

router.get('/cod-ledger', requireRiderAuth, async (req, res, next) => {
  try {
    const rider = await Rider.findById(req.rider!.id).lean();
    if (!rider) return next(Errors.notFound('Rider'));
    const cfg = await getRiderConfig();

    const entries = await CodLedgerEntry.find({ riderId: rider._id })
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({
      cashHeld: rider.cashHeld,
      codLimit: cfg.codLimit,
      codWarnPercent: cfg.codWarnPercent,
      percentUsed: Math.min(100, Math.round((rider.cashHeld / cfg.codLimit) * 100)),
      entries,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/cod-deposit',
  requireRiderAuth,
  idempotencyGuard,
  validate({
    body: z.object({
      amount: z.number().positive(),
      depositedTo: z.string().trim().min(2).max(80),
      reference: z.string().trim().max(80).optional(),
      note: z.string().trim().max(200).optional(),
      proofPhoto: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const rider = await Rider.findById(req.rider!.id);
      if (!rider) return next(Errors.notFound('Rider'));
      if (req.body.amount > rider.cashHeld) {
        return next(Errors.badRequest(`Deposit amount cannot exceed cash held (₹${rider.cashHeld})`));
      }

      let proofRef = req.body.reference;
      if (req.body.proofPhoto && req.body.proofPhoto.startsWith('data:')) {
        const stored = await storageProvider.putDataUrl(req.body.proofPhoto, `cod-${rider.riderCode}`);
        proofRef = storageProvider.getSignedPath(stored.key, 3600);
      }

      const entry = await CodLedgerEntry.create({
        riderId: rider._id,
        type: 'deposit_requested',
        amount: req.body.amount,
        balanceAfter: rider.cashHeld, // Does NOT reduce cashHeld until Partner/Admin confirms
        depositedTo: req.body.depositedTo,
        reference: proofRef,
        note: req.body.note,
      });

      getIO()?.to('admin').emit('rider:cod_deposit_requested', {
        riderId: rider.id,
        name: rider.name,
        amount: req.body.amount,
      });

      res.status(201).json({ entry });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/sos',
  requireRiderAuth,
  sosLimiter,
  validate({
    body: z.object({
      location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
      orderId: z.string().optional(),
      note: z.string().max(300).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const incident = await SosIncident.create({
        riderId: req.rider!.id,
        orderId: req.body.orderId || undefined,
        location: req.body.location,
        notes: req.body.note,
        status: 'open',
      });

      getIO()?.to('admin').emit('rider:sos', {
        incidentId: incident.id,
        riderId: req.rider!.id,
        name: req.rider!.name,
        phone: req.rider!.phone,
        location: req.body.location,
        orderId: req.body.orderId,
      });

      await recordAudit({
        actorId: req.rider!.id,
        actorName: req.rider!.name,
        actorRole: 'rider',
        event: 'rider_sos_triggered',
        objectType: 'SosIncident',
        objectId: incident.id,
        after: req.body.location,
        req,
      });

      res.status(201).json({ incident });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/shifts', requireRiderAuth, async (req, res, next) => {
  try {
    const items = await RiderShiftBooking.find({ riderId: req.rider!.id, status: 'booked' })
      .sort({ date: 1 })
      .limit(30)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/shifts',
  requireRiderAuth,
  validate({
    body: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      slot: z.enum(['07:00-11:00', '11:00-15:00', '15:00-19:00', '19:00-23:00']),
    }),
  }),
  async (req, res, next) => {
    try {
      const booking = await RiderShiftBooking.findOneAndUpdate(
        { riderId: req.rider!.id, date: req.body.date, slot: req.body.slot },
        { $set: { status: 'booked' } },
        { upsert: true, new: true }
      );
      res.status(201).json({ booking });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/demand-heatmap', requireRiderAuth, async (_req, res, next) => {
  try {
    const stores = await Store.find({ status: { $in: ['open', 'busy'] } })
      .select('name city location activeOrderCount')
      .limit(20)
      .lean();
    const zones = stores.map((s) => ({
      storeId: s._id.toString(),
      name: s.name,
      city: s.city,
      lat: s.location.coordinates[1],
      lng: s.location.coordinates[0],
      demandLevel: (s.activeOrderCount || 0) >= 8 ? 'high' : (s.activeOrderCount || 0) >= 3 ? 'medium' : 'normal',
      activeOrders: s.activeOrderCount || 0,
    }));
    res.json({ zones });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/device-token',
  requireRiderAuth,
  validate({
    body: z.object({
      token: z.string().min(10).max(512),
      platform: z.enum(['android', 'ios', 'web']).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      await registerDeviceToken(req.rider!.id, 'rider', req.body.token, req.body.platform ?? 'android');
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/device-token', requireRiderAuth, async (req, res, next) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token : undefined;
    await unregisterDeviceToken(req.rider!.id, 'rider', token);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/delete-account', requireRiderAuth, async (req, res, next) => {
  try {
    const rider = await Rider.findById(req.rider!.id);
    if (!rider) return next(Errors.notFound('Rider'));

    if (rider.isOnline || rider.onDeliveryOrderId) {
      return next(Errors.badRequest('Go offline and finish any active delivery before deleting your account'));
    }
    if ((rider.cashHeld ?? 0) > 0) {
      return next(Errors.badRequest('Settle your pending COD cash before deleting your account'));
    }

    const openOrder = await Order.findOne({
      riderId: rider._id,
      status: { $in: ['rider_assigned', 'picked_up', 'out_for_delivery'] },
    });
    if (openOrder) {
      return next(Errors.badRequest('Cannot delete account while a delivery is active'));
    }

    const firebaseUid = rider.firebaseUid;
    await Rider.findByIdAndUpdate(rider.id, {
      $set: {
        name: 'Deleted Rider',
        isOnline: false,
        availability: 'offline',
        status: 'suspended',
      },
      $unset: {
        phone: 1,
        email: 1,
        firebaseUid: 1,
        bankAccount: 1,
        bankIfsc: 1,
        upiId: 1,
        vehicleNumber: 1,
      },
    });

    await Promise.all([
      RefreshToken.deleteMany({ subjectId: rider.id, subjectType: 'rider' }),
      DeviceToken.deleteMany({ subjectId: rider.id, subjectType: 'rider' }),
      deleteFirebaseUserByUid(firebaseUid),
    ]);

    clearRoleAuthCookies(res, 'rider');
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
