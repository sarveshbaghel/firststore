import { setRoleAuthCookies, clearRoleAuthCookies } from '../../utils/cookies';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { phoneSchema } from '@firststore/shared';
import { StaffUser } from '../../models/StaffUser';
import { Store } from '../../models/Store';
import { Order } from '../../models/Order';
import { InventoryItem } from '../../models/InventoryItem';
import { Category, Product } from '../../models/Catalogue';
import { storageProvider } from '../../services/storageProvider';
import { AuditLog } from '../../models/AuditLog';
import { Settlement } from '../../models/Settlement';
import { Refund } from '../../models/Refund';
import { Rider } from '../../models/Rider';
import { CodLedgerEntry } from '../../models/RiderOps';
import { PartnerDispute } from '../../models/PartnerOps';
import { allowDevOtp, env } from '../../config/env';
import { Errors } from '../../utils/errors';
import { validate } from '../../middleware/validate';
import { requirePartnerAuth } from '../../middleware/auth';
import { idempotencyGuard } from '../../middleware/idempotency';
import { recordAudit } from '../../utils/audit';
import { getIO } from '../../realtime/socket';
import { dispatchOrderToNextRider } from '../../services/riderDispatch';
import { notificationService } from '../../services/notificationService';
import { issueTokenPair, revokeRefreshToken, rotateRefreshToken } from '../../utils/tokens';
import { assertVerifiedFirebaseEmail, deleteFirebaseUserByUid, verifyFirebaseIdToken } from '../../utils/firebaseAuth';
import { RefreshToken } from '../../models/RefreshToken';
import { DeviceToken } from '../../models/DeviceToken';
import { registerDeviceToken, unregisterDeviceToken, sendPushToCustomer } from '../../services/pushNotifications';

const router = Router();
const partnerAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * POST /v1/partner/auth/send-otp
 */
router.post(
  '/auth/send-otp',
  partnerAuthLimiter,
  validate({ body: z.object({ phone: phoneSchema }) }),
  async (req, res, next) => {
    try {
      const staff = await StaffUser.findOne({ phone: req.body.phone, isActive: true });
      if (!staff) {
        return next(Errors.notFound('No active partner or staff account found for this phone'));
      }
      const otp = !allowDevOtp
        ? Math.floor(100000 + Math.random() * 900000).toString()
        : '123456';
      staff.pendingOtp = otp;
      staff.pendingOtpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
      await staff.save();

      res.json({ sent: true, ...(allowDevOtp ? { devOtp: otp } : {}) });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /v1/partner/auth/login
 * Login via Phone + OTP OR Phone + 4-digit PIN (PRD 13.2).
 */
router.post(
  '/auth/login',
  partnerAuthLimiter,
  validate({
    body: z.object({
      phone: phoneSchema,
      otp: z.string().optional(),
      pin: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { phone, otp, pin } = req.body;
      const staff = await StaffUser.findOne({ phone, isActive: true });
      if (!staff) {
        return next(Errors.unauthorized('Account not found or deactivated'));
      }

      if (otp) {
        if (
          !staff.pendingOtp ||
          !staff.pendingOtpExpiresAt ||
          staff.pendingOtpExpiresAt < new Date() ||
          staff.pendingOtp !== otp
        ) {
          return next(Errors.unauthorized('Incorrect or expired OTP'));
        }
        staff.pendingOtp = undefined;
        staff.pendingOtpExpiresAt = undefined;
        await staff.save();
      } else if (pin) {
        const match = staff.pinHash ? await bcrypt.compare(pin, staff.pinHash) : false;
        if (!match) return next(Errors.unauthorized('Incorrect 4-digit PIN'));
      } else {
        return next(Errors.badRequest('Provide OTP or 4-digit PIN'));
      }

      const stores = await Store.find({ _id: { $in: staff.storeIds } })
        .select('name code address city status busyExtraMins rating')
        .lean();

      const { accessToken, refreshToken } = await issueTokenPair(staff.id, 'partner', {
        id: staff.id,
        phone: staff.phone,
        name: staff.name,
        role: staff.role,
        franchiseId: staff.franchiseId?.toString() || '',
        storeIds: staff.storeIds.map((s) => s.toString()),
        type: 'partner',
      });

      setRoleAuthCookies(res, 'partner', { accessToken, refreshToken });
      res.json({
        accessToken,
        refreshToken,
        staff: {
          id: staff.id,
          name: staff.name,
          phone: staff.phone,
          role: staff.role,
          onDuty: staff.onDuty,
          franchiseId: staff.franchiseId,
          stores,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/refresh',
  partnerAuthLimiter,
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken, 'partner', async (id) => {
        const staff = await StaffUser.findById(id).lean();
        if (!staff || !staff.isActive) return null;
        return {
          id: staff._id.toString(),
          phone: staff.phone,
          name: staff.name,
          role: staff.role,
          franchiseId: staff.franchiseId?.toString() || '',
          storeIds: staff.storeIds.map((s) => s.toString()),
          type: 'partner',
        };
      });
      setRoleAuthCookies(res, 'partner', tokens);
      res.json(tokens);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/firebase',
  partnerAuthLimiter,
  validate({ body: z.object({ idToken: z.string().min(20) }) }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      assertVerifiedFirebaseEmail(fb);
      const orClauses: Record<string, unknown>[] = [{ firebaseUid: fb.uid }];
      if (fb.email) orClauses.push({ email: fb.email });
      if (fb.phone) orClauses.push({ phone: fb.phone });

      const staff = await StaffUser.findOne({ $or: orClauses });
      if (!staff) {
        return next(Errors.notFound('Partner account not found. Please sign up first.'));
      }
      if (staff.status === 'pending') {
        res.status(403).json({
          code: 'ACCOUNT_PENDING',
          message: 'Your partner application is pending admin approval.',
          status: 'pending',
        });
        return;
      }
      if (staff.status === 'rejected') {
        res.status(403).json({
          code: 'ACCOUNT_REJECTED',
          message: staff.statusReason || 'Your partner application was rejected.',
          status: 'rejected',
        });
        return;
      }
      if (staff.status === 'invited') {
        staff.status = 'approved';
        staff.isActive = true;
      }
      if (!staff.isActive) {
        return next(Errors.forbidden('Your store staff account is deactivated.'));
      }
      if (!staff.firebaseUid) staff.firebaseUid = fb.uid;
      if (!staff.email && fb.email) staff.email = fb.email;
      await staff.save();

      const stores = await Store.find({ _id: { $in: staff.storeIds } })
        .select('name code address city status busyExtraMins rating')
        .lean();

      const { accessToken, refreshToken } = await issueTokenPair(staff.id, 'partner', {
        id: staff.id,
        phone: staff.phone,
        name: staff.name,
        role: staff.role,
        franchiseId: staff.franchiseId?.toString() || '',
        storeIds: staff.storeIds.map((s) => s.toString()),
        type: 'partner',
      });

      setRoleAuthCookies(res, 'partner', { accessToken, refreshToken });
      res.json({
        accessToken,
        refreshToken,
        staff: {
          id: staff.id,
          name: staff.name,
          phone: staff.phone,
          role: staff.role,
          onDuty: staff.onDuty,
          franchiseId: staff.franchiseId,
          stores,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/signup',
  partnerAuthLimiter,
  validate({
    body: z.object({
      idToken: z.string().min(20),
      name: z.string().trim().min(2).max(80),
      phone: phoneSchema,
      businessName: z.string().trim().min(2).max(120),
      city: z.string().trim().min(2).max(60),
      address: z.string().trim().min(5).max(300),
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
      const existing = await StaffUser.findOne({ $or: orClauses });

      if (existing) {
        if (existing.status === 'invited') {
          existing.status = 'approved';
          existing.isActive = true;
          existing.firebaseUid = fb.uid;
          if (fb.email && !existing.email) existing.email = fb.email;
          await existing.save();

          const stores = await Store.find({ _id: { $in: existing.storeIds } })
            .select('name code address city status busyExtraMins rating')
            .lean();
          const { accessToken, refreshToken } = await issueTokenPair(existing.id, 'partner', {
            id: existing.id,
            phone: existing.phone,
            name: existing.name,
            role: existing.role,
            franchiseId: existing.franchiseId?.toString() || '',
            storeIds: existing.storeIds.map((s) => s.toString()),
            type: 'partner',
          });
          setRoleAuthCookies(res, 'partner', { accessToken, refreshToken });
          res.status(200).json({
            activatedInvited: true,
            accessToken,
            refreshToken,
            staff: {
              id: existing.id,
              name: existing.name,
              phone: existing.phone,
              role: existing.role,
              onDuty: existing.onDuty,
              franchiseId: existing.franchiseId,
              stores,
            },
          });
          return;
        }
        return next(Errors.conflict('A partner account or application already exists. Please log in.'));
      }

      const application = await StaffUser.create({
        name: req.body.name,
        phone: verifiedPhone,
        email: fb.email,
        firebaseUid: fb.uid,
        role: 'owner',
        status: 'pending',
        isActive: false,
        storeIds: [],
        applicationDetails: {
          businessName: req.body.businessName,
          city: req.body.city,
          address: req.body.address,
          consentGiven: true,
        },
      });

      res.status(201).json({
        status: application.status,
        message: 'Partner application submitted and pending admin approval.',
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/auth/logout', async (req, res, next) => {
  try {
    clearRoleAuthCookies(res, 'partner');
    if (typeof req.body?.refreshToken === 'string') {
      await revokeRefreshToken(req.body.refreshToken);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requirePartnerAuth, async (req, res, next) => {
  try {
    const staff = await StaffUser.findById(req.partner!.id).select('-pinHash -pendingOtp').lean();
    if (!staff) return next(Errors.notFound('StaffUser'));
    const stores = await Store.find({ _id: { $in: staff.storeIds } })
      .select('name code address city status busyExtraMins rating')
      .lean();
    res.json({ staff: { ...staff, stores } });
  } catch (err) {
    next(err);
  }
});

router.post('/shift', requirePartnerAuth, async (req, res, next) => {
  try {
    const staff = await StaffUser.findById(req.partner!.id);
    if (!staff) return next(Errors.notFound('StaffUser'));
    staff.onDuty = !staff.onDuty;
    staff.shiftStartedAt = staff.onDuty ? new Date() : undefined;
    await staff.save();
    res.json({ onDuty: staff.onDuty });
  } catch (err) {
    next(err);
  }
});

/**
 * Store Home Summary & Heartbeat (PRD 13.3)
 */
router.get('/stores/:storeId/summary', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());

    const store = await Store.findById(storeId).lean();
    if (!store) return next(Errors.notFound('Store'));

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const [orders, lowStockCount] = await Promise.all([
      Order.find({ storeId }).sort({ createdAt: 1 }).lean(),
      InventoryItem.countDocuments({
        storeId,
        $expr: { $lte: [{ $subtract: ['$onHand', '$reserved'] }, '$reorderLevel'] },
      }),
    ]);

    const todayOrders = orders.filter((o) => new Date(o.createdAt) >= startOfDay);
    const todayEarnings = todayOrders
      .filter((o) => o.status === 'delivered')
      .reduce((sum, o) => sum + Math.max(0, o.bill.grandTotal - 15), 0);

    res.json({
      store,
      summary: {
        todayCount: todayOrders.length,
        newOrders: orders.filter((o) => o.status === 'placed').length,
        inPacking: orders.filter((o) => ['accepted_by_store', 'packing'].includes(o.status)).length,
        readyForPickup: orders.filter((o) => o.status === 'packed').length,
        delivered: todayOrders.filter((o) => o.status === 'delivered').length,
        cancelled: todayOrders.filter((o) => o.status.startsWith('cancelled')).length,
        todayEarnings,
        lowStockCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/stores/:storeId/heartbeat', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
    await Store.findByIdAndUpdate(storeId, { lastHeartbeatAt: new Date() });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/stores/:storeId/status',
  requirePartnerAuth,
  validate({
    body: z.object({
      status: z.enum(['open', 'closed', 'busy']),
      busyExtraMins: z.number().int().min(15).max(60).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const storeId = String(req.params.storeId);
      if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
      if (req.partner!.role === 'picker') {
        return next(Errors.forbidden('Pickers cannot change store open/close status'));
      }

      // PRD 13.3: Closing is blocked while orders are open
      if (req.body.status === 'closed') {
        const openCount = await Order.countDocuments({
          storeId,
          status: { $in: ['placed', 'accepted_by_store', 'packing', 'packed'] },
        });
        if (openCount > 0) {
          return next(
            Errors.badRequest(`Cannot close store while ${openCount} open orders are in progress`)
          );
        }
      }

      const store = await Store.findByIdAndUpdate(
        storeId,
        {
          status: req.body.status,
          busyExtraMins: req.body.status === 'busy' ? req.body.busyExtraMins ?? 15 : 0,
          busyUntil:
            req.body.status === 'busy' ? new Date(Date.now() + 30 * 60 * 1000) : undefined,
          lastHeartbeatAt: new Date(),
        },
        { new: true }
      );

      res.json({ store });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Orders List & Picking/Packing/Handover Workflow (PRD 13.4, 13.5, 13.6)
 */
router.get('/stores/:storeId/orders', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());

    const tab = typeof req.query.tab === 'string' ? req.query.tab : 'new';
    const statusMap: Record<string, string[]> = {
      new: ['placed'],
      packing: ['accepted_by_store', 'packing'],
      ready: ['packed', 'rider_assigned'],
      handed_over: ['picked_up', 'out_for_delivery'],
      completed: ['delivered'],
      cancelled: ['cancelled_by_customer', 'cancelled_by_store', 'cancelled_by_admin'],
    };

    const statuses = statusMap[tab] || statusMap.new;
    const items = await Order.find({ storeId, status: { $in: statuses } })
      .sort({ createdAt: tab === 'completed' || tab === 'cancelled' ? -1 : 1 }) // oldest first for active tabs per PRD 13.4
      .limit(50)
      .lean();

    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/orders/:orderId/accept',
  requirePartnerAuth,
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.orderId);
      if (!order) return next(Errors.notFound('Order'));
      if (!req.partner!.storeIds.includes(order.storeId.toString())) return next(Errors.forbidden());
      if (!['placed', 'accepted_by_store'].includes(order.status)) {
        return next(Errors.conflict(`Cannot reject order in status '${order.status}'`));
      }
      if (order.status !== 'placed') {
        return next(Errors.badRequest('Order has already been handled'));
      }

      order.status = 'packing';
      order.timeline.push({
        status: 'accepted_by_store',
        actor: req.partner!.name,
        at: new Date(),
      });
      order.timeline.push({
        status: 'packing',
        actor: req.partner!.name,
        at: new Date(),
      });
      await order.save();

      getIO()?.to(`order:${order.id}`).emit('order:status', { status: 'packing' });
      getIO()?.to('admin').emit('order:updated', { orderId: order.id, status: 'packing' });
      if (order.customerId) {
        sendPushToCustomer(order.customerId.toString(), {
          title: `Order #${order.orderNumber} is being packed`,
          body: 'Store has accepted and started packing your order.',
          orderId: order.id,
          status: 'packing',
        }).catch(() => {});
      }

      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/orders/:orderId/reject',
  requirePartnerAuth,
  validate({
    body: z.object({ reason: z.enum(['out_of_stock', 'too_busy', 'closing']) }),
  }),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.orderId);
      if (!order) return next(Errors.notFound('Order'));
      if (!req.partner!.storeIds.includes(order.storeId.toString())) return next(Errors.forbidden());
      if (!['placed', 'accepted_by_store'].includes(order.status)) {
        return next(Errors.conflict(`Cannot reject order in status '${order.status}'`));
      }

      order.status = 'cancelled_by_store';
      order.timeline.push({
        status: 'cancelled_by_store',
        actor: req.partner!.name,
        reason: req.body.reason,
        at: new Date(),
      });
      await order.save();

      for (const item of order.items) {
        await InventoryItem.updateOne(
          { storeId: order.storeId, productId: item.productId },
          { $inc: { reserved: -item.qty } }
        );
      }

      getIO()?.to(`order:${order.id}`).emit('order:status', { status: 'cancelled_by_store' });
      if (order.customerId) {
        sendPushToCustomer(order.customerId.toString(), {
          title: `Order #${order.orderNumber} cancelled`,
          body: 'The store could not fulfil this order.',
          orderId: order.id,
          status: 'cancelled_by_store',
        }).catch(() => {});
      }
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/orders/:orderId/items/:itemIndex',
  requirePartnerAuth,
  validate({
    body: z.object({ status: z.enum(['pending', 'picked', 'replaced', 'removed']) }),
  }),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.orderId);
      if (!order) return next(Errors.notFound('Order'));
      if (!req.partner!.storeIds.includes(order.storeId.toString())) return next(Errors.forbidden());
      if (!['placed', 'accepted_by_store', 'packing'].includes(order.status)) {
        return next(Errors.conflict(`Cannot pick items for order in status '${order.status}'`));
      }

      const idx = Number(req.params.itemIndex);
      if (Number.isNaN(idx) || !order.items[idx]) {
        return next(Errors.notFound('OrderItem'));
      }

      order.items[idx].status = req.body.status;
      if (req.body.status === 'removed') {
        // PRD 13.5: marking unavailable sets stock to 0 for that SKU
        await InventoryItem.updateOne(
          { storeId: order.storeId, productId: order.items[idx].productId },
          { $set: { onHand: 0, reserved: 0, isAvailable: false } }
        );
      }
      await order.save();

      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/orders/:orderId/pack', requirePartnerAuth, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) return next(Errors.notFound('Order'));
    if (!req.partner!.storeIds.includes(order.storeId.toString())) return next(Errors.forbidden());

    // PRD 13.13: Cannot mark packed while any item is still unpicked
    const hasPending = order.items.some((i) => i.status === 'pending');
    if (hasPending) {
      return next(Errors.badRequest('Pick or mark unavailable every item before packing'));
    }

    // Stage 4 Compliance: FSSAI shelf-life block (< 45 days or < 30% remaining) + food/non-food split
    const activeItems = order.items.filter((i) => i.status !== 'removed');
    const prodIds = activeItems.map((i) => i.productId);
    const [prods, invs] = await Promise.all([
      Product.find({ _id: { $in: prodIds } }).select('isFood shelfLifeDays name').lean(),
      InventoryItem.find({ storeId: order.storeId, productId: { $in: prodIds } })
        .select('productId expiryDate')
        .lean(),
    ]);
    const prodMap = new Map(prods.map((p) => [p._id.toString(), p]));
    const invMap = new Map(invs.map((inv) => [inv.productId.toString(), inv]));

    let hasFood = false;
    let hasNonFood = false;
    for (const item of activeItems) {
      const p = prodMap.get(item.productId.toString());
      if (p?.isFood) hasFood = true;
      else hasNonFood = true;

      const inv = invMap.get(item.productId.toString());
      if (inv?.expiryDate) {
        const daysLeft = (new Date(inv.expiryDate).getTime() - Date.now()) / (24 * 60 * 60 * 1000);
        const minDays = p?.shelfLifeDays ? Math.max(45, p.shelfLifeDays * 0.3) : 45;
        if (daysLeft < minDays) {
          return next(
            Errors.badRequest(
              `Shelf-life block: ${p?.name || item.name} has ${Math.max(0, Math.floor(daysLeft))} days left (min ${Math.ceil(minDays)} days)`
            )
          );
        }
      }
    }

    order.status = 'packed';
    order.timeline.push({ status: 'packed', actor: req.partner!.name, at: new Date() });
    await order.save();

    getIO()?.to(`order:${order.id}`).emit('order:status', { status: 'packed' });
    getIO()?.to('admin').emit('order:updated', { orderId: order.id, status: 'packed' });
    if (order.customerId) {
      sendPushToCustomer(order.customerId.toString(), {
        title: `Order #${order.orderNumber} packed`,
        body: 'Looking for a delivery rider nearby.',
        orderId: order.id,
        status: 'packed',
      }).catch(() => {});
    }
    dispatchOrderToNextRider(order.id).catch((err) => console.error('Dispatch error:', err));

    res.json({ order, separateBagsRequired: hasFood && hasNonFood });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/orders/:orderId/handover',
  requirePartnerAuth,
  validate({ body: z.object({ code: z.string().regex(/^\d{4}$/, 'Enter 4-digit handover code') }) }),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.orderId);
      if (!order) return next(Errors.notFound('Order'));
      if (!req.partner!.storeIds.includes(order.storeId.toString())) return next(Errors.forbidden());
      if (!['placed', 'accepted_by_store'].includes(order.status)) {
        return next(Errors.conflict(`Cannot reject order in status '${order.status}'`));
      }

      if (order.handoverCode !== req.body.code) {
        return next(Errors.badRequest('Handover code does not match'));
      }

      order.status = 'picked_up';
      order.timeline.push({ status: 'picked_up', actor: req.partner!.name, at: new Date() });
      await order.save();

      getIO()?.to(`order:${order.id}`).emit('order:status', { status: 'picked_up' });
      if (order.customerId) {
        sendPushToCustomer(order.customerId.toString(), {
          title: `Order #${order.orderNumber} picked up`,
          body: 'Your order is on the way.',
          orderId: order.id,
          status: 'picked_up',
        }).catch(() => {});
      }
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Store Inventory (PRD 13.7 — prices read-only)
 */
router.get('/stores/:storeId/inventory', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());

    const filter: Record<string, unknown> = { storeId };
    if (req.query.filter === 'low') {
      filter.$expr = { $lte: [{ $subtract: ['$onHand', '$reserved'] }, '$reorderLevel'] };
    } else if (req.query.filter === 'zero') {
      filter.onHand = 0;
    }

    const items = await InventoryItem.find(filter)
      .populate('productId', 'sku name brand packSize sellingPrice mrp')
      .sort({ onHand: 1 })
      .limit(100)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/inventory/:id',
  requirePartnerAuth,
  validate({
    body: z.object({
      action: z.enum(['stock_in', 'cycle_count', 'wastage', 'toggle_availability']),
      quantity: z.number().int().min(0).optional(),
      batchNumber: z.string().optional(),
      expiryDate: z.string().optional(),
      reason: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const inv = await InventoryItem.findById(req.params.id);
      if (!inv) return next(Errors.notFound('InventoryItem'));
      if (!req.partner!.storeIds.includes(inv.storeId.toString())) return next(Errors.forbidden());

      const prevOnHand = inv.onHand;
      const { action, quantity = 0, batchNumber, expiryDate, reason } = req.body;

      if (action === 'stock_in') {
        inv.onHand += quantity;
        inv.isAvailable = inv.onHand > 0;
        if (batchNumber) inv.batchNumber = batchNumber;
        if (expiryDate) inv.expiryDate = new Date(expiryDate);
      } else if (action === 'cycle_count') {
        inv.onHand = Math.max(inv.reserved, quantity);
        inv.lastCountedAt = new Date();
        inv.isAvailable = inv.onHand > 0;
      } else if (action === 'wastage') {
        inv.onHand = Math.max(inv.reserved, inv.onHand - quantity);
        inv.isAvailable = inv.onHand > 0;
      } else if (action === 'toggle_availability') {
        inv.isAvailable = !inv.isAvailable;
      }

      await inv.save();

      if (inv.isAvailable && inv.onHand > 0 && (action === 'stock_in' || action === 'toggle_availability')) {
        notificationService
          .notifyRestock(inv.productId.toString(), 'Product')
          .catch(() => {});
      }

      await recordAudit({
        actorId: req.partner!.id,
        actorName: req.partner!.name,
        actorRole: `partner_${req.partner!.role}`,
        event: `partner_inventory_${action}`,
        objectType: 'InventoryItem',
        objectId: inv.id,
        before: { onHand: prevOnHand },
        after: { onHand: inv.onHand, isAvailable: inv.isAvailable },
        reason,
        req,
      });

      res.json({ inventory: inv });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Earnings & Settlements (PRD 13.8 — Owner only for bank/settlements)
 */
router.get('/stores/:storeId/earnings', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
    if (req.partner!.role === 'picker') {
      return next(Errors.forbidden('Pickers cannot view financial earnings'));
    }

    const [orders, settlements, refundsAgg] = await Promise.all([
      Order.find({ storeId, status: 'delivered' })
        .select('orderNumber bill createdAt')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      Settlement.find({ franchiseId: req.partner!.franchiseId }).sort({ createdAt: -1 }).lean(),
      Refund.aggregate([
        { $match: { storeId: new (await import('mongoose')).default.Types.ObjectId(storeId), status: 'processed' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    const grossSales = orders.reduce((s, o) => s + o.bill.grandTotal, 0);
    const platformFee = orders.length * 15;
    const refunds = refundsAgg[0]?.total ?? 0;
    const netPayable = Math.max(0, grossSales - platformFee - refunds);

    res.json({
      totals: { grossSales, platformFee, refunds, netPayable, orderCount: orders.length },
      orders,
      settlements: req.partner!.role === 'owner' ? settlements : [],
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Staff Management (PRD 13.9 — Owner & Store Manager)
 */
router.get('/stores/:storeId/staff', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
    if (req.partner!.role === 'picker') return next(Errors.forbidden());

    const items = await StaffUser.find({ storeIds: storeId })
      .select('-pinHash -pendingOtp')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/stores/:storeId/staff',
  requirePartnerAuth,
  validate({
    body: z.object({
      name: z.string().trim().min(2),
      phone: phoneSchema,
      role: z.enum(['store_manager', 'picker']),
      pin: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits'),
    }),
  }),
  async (req, res, next) => {
    try {
      const storeId = String(req.params.storeId);
      if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
      if (req.partner!.role === 'picker') return next(Errors.forbidden());

      const pinHash = await bcrypt.hash(req.body.pin, 10);
      const staff = await StaffUser.create({
        name: req.body.name,
        phone: req.body.phone,
        role: req.body.role,
        franchiseId: req.partner!.franchiseId,
        storeIds: [storeId],
        pinHash,
        isActive: true,
      });

      res.status(201).json({
        staff: {
          id: staff.id,
          name: staff.name,
          phone: staff.phone,
          role: staff.role,
          isActive: staff.isActive,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/staff/:staffId/toggle', requirePartnerAuth, async (req, res, next) => {
  try {
    if (req.partner!.role === 'picker') return next(Errors.forbidden());
    const staff = await StaffUser.findById(req.params.staffId);
    if (!staff) return next(Errors.notFound('StaffUser'));
    const hasOverlap = staff.storeIds.some((id) => req.partner!.storeIds.includes(id.toString()));
    if (!hasOverlap) return next(Errors.forbidden('Staff member belongs to another store'));
    staff.isActive = !staff.isActive;
    await staff.save();
    res.json({ staff: { id: staff.id, isActive: staff.isActive } });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:orderId/regenerate-handover', requirePartnerAuth, async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.orderId);
    if (!order) return next(Errors.notFound('Order'));
    if (!req.partner!.storeIds.includes(order.storeId.toString())) return next(Errors.forbidden());
    order.handoverCode = String(Math.floor(1000 + Math.random() * 9000));
    order.handoverAttempts = 0;
    await order.save();
    res.json({ handoverCode: order.handoverCode });
  } catch (err) {
    next(err);
  }
});

router.get('/stores/:storeId/cod-deposits', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
    const items = await CodLedgerEntry.find({
      type: 'deposit_requested',
      depositStatus: { $nin: ['confirmed', 'rejected'] },
    })
      .populate('riderId', 'name phone riderCode cashHeld')
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post('/cod-deposits/:entryId/confirm', requirePartnerAuth, idempotencyGuard, async (req, res, next) => {
  try {
    if (req.partner!.role === 'picker') return next(Errors.forbidden());
    const reqEntry = await CodLedgerEntry.findOneAndUpdate(
      {
        _id: req.params.entryId,
        type: 'deposit_requested',
        depositStatus: { $nin: ['confirmed', 'rejected'] },
      },
      { $set: { depositStatus: 'confirmed' } },
      { new: true }
    );
    if (!reqEntry) {
      const exists = await CodLedgerEntry.findById(req.params.entryId).lean();
      if (!exists || exists.type !== 'deposit_requested') {
        return next(Errors.notFound('DepositRequest'));
      }
      return next(Errors.conflict('Deposit request has already been processed'));
    }
    const rider = await Rider.findById(reqEntry.riderId);
    if (!rider) return next(Errors.notFound('Rider'));

    rider.cashHeld = Math.max(0, rider.cashHeld - reqEntry.amount);
    await rider.save();
    await CodLedgerEntry.create({
      riderId: rider._id,
      type: 'deposit_confirmed',
      amount: reqEntry.amount,
      balanceAfter: rider.cashHeld,
      depositedTo: reqEntry.depositedTo,
      reference: reqEntry.reference,
      note: 'Confirmed at Store by Partner',
      confirmedBy: req.partner!.name,
    });
    res.json({ ok: true, cashHeld: rider.cashHeld });
  } catch (err) {
    next(err);
  }
});

/**
 * Store Settings: Opening Hours, Holidays, Capacity (Stage 3)
 */
router.get('/stores/:storeId/settings', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
    const store = await Store.findById(storeId)
      .select('name code address maxOrdersAtOnce openingHours holidayOverrides scheduledCloseTime')
      .lean();
    if (!store) return next(Errors.notFound('Store'));
    res.json({ settings: store });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/stores/:storeId/settings',
  requirePartnerAuth,
  validate({
    body: z.object({
      maxOrdersAtOnce: z.number().int().min(1).max(100).optional(),
      scheduledCloseTime: z.string().max(10).optional(),
      openingHours: z
        .array(
          z.object({
            day: z.number().int().min(0).max(6),
            openTime: z.string(),
            closeTime: z.string(),
            isClosed: z.boolean(),
          })
        )
        .optional(),
      holidayOverrides: z
        .array(
          z.object({
            date: z.string(),
            label: z.string(),
            isClosed: z.boolean(),
          })
        )
        .optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const storeId = String(req.params.storeId);
      if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
      if (req.partner!.role === 'picker') return next(Errors.forbidden());

      const store = await Store.findByIdAndUpdate(
        storeId,
        { $set: req.body },
        { new: true }
      ).select('name code address maxOrdersAtOnce openingHours holidayOverrides scheduledCloseTime');
      if (!store) return next(Errors.notFound('Store'));
      res.json({ settings: store });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Inventory Bulk Upload, 7-Day Expiry, History & Reorder Suggestions (Stage 3)
 */
router.post(
  '/stores/:storeId/inventory/bulk',
  requirePartnerAuth,
  validate({
    body: z.object({
      rows: z
        .array(
          z.object({
            sku: z.string().trim().min(1),
            onHand: z.number().int().min(0),
            batchNumber: z.string().optional(),
            expiryDate: z.string().optional(),
          })
        )
        .min(1)
        .max(200),
    }),
  }),
  async (req, res, next) => {
    try {
      const storeId = String(req.params.storeId);
      if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());

      const skus = req.body.rows.map((r: { sku: string }) => r.sku);
      const products = await Product.find({ sku: { $in: skus } }).select('_id sku').lean();
      const skuMap = new Map(products.map((p) => [p.sku, p._id]));

      let updated = 0;
      for (const row of req.body.rows) {
        const pid = skuMap.get(row.sku);
        if (!pid) continue;
        await InventoryItem.updateOne(
          { storeId, productId: pid },
          {
            $set: {
              onHand: row.onHand,
              isAvailable: row.onHand > 0,
              ...(row.batchNumber ? { batchNumber: row.batchNumber } : {}),
              ...(row.expiryDate ? { expiryDate: new Date(row.expiryDate) } : {}),
            },
          }
        );
        updated++;
      }

      res.json({ updated, totalRows: req.body.rows.length });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/stores/:storeId/inventory/expiring', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
    const inSevenDays = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const items = await InventoryItem.find({
      storeId,
      expiryDate: { $lte: inSevenDays, $ne: null },
      onHand: { $gt: 0 },
    })
      .populate('productId', 'sku name brand packSize')
      .sort({ expiryDate: 1 })
      .limit(50)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.get('/stores/:storeId/inventory/history', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
    const logs = await AuditLog.find({ event: /^partner_inventory_/ })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ items: logs });
  } catch (err) {
    next(err);
  }
});

router.get('/stores/:storeId/inventory/reorder-suggestions', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
    const items = await InventoryItem.find({
      storeId,
      $expr: { $lte: [{ $subtract: ['$onHand', '$reserved'] }, '$reorderLevel'] },
    })
      .populate('productId', 'sku name brand packSize')
      .limit(50)
      .lean();
    const suggestions = items.map((i) => ({
      inventoryId: i._id,
      product: i.productId,
      available: Math.max(0, i.onHand - i.reserved),
      reorderLevel: i.reorderLevel,
      suggestedQty: Math.max(10, i.reorderLevel * 3 - i.onHand),
    }));
    res.json({ items: suggestions });
  } catch (err) {
    next(err);
  }
});

/**
 * Earnings Deduction Disputes (Stage 3)
 */
router.get('/stores/:storeId/disputes', requirePartnerAuth, async (req, res, next) => {
  try {
    const storeId = String(req.params.storeId);
    if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
    if (req.partner!.role === 'picker') return next(Errors.forbidden());
    const items = await PartnerDispute.find({ storeId }).sort({ createdAt: -1 }).limit(50).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/stores/:storeId/disputes',
  requirePartnerAuth,
  validate({
    body: z.object({
      amount: z.number().positive(),
      reason: z.string().trim().min(3).max(120),
      note: z.string().trim().min(3).max(500),
      orderId: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const storeId = String(req.params.storeId);
      if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
      if (req.partner!.role === 'picker') return next(Errors.forbidden());
      const dispute = await PartnerDispute.create({
        storeId,
        franchiseId: req.partner!.franchiseId,
        orderId: req.body.orderId || undefined,
        amount: req.body.amount,
        reason: req.body.reason,
        note: req.body.note,
        createdBy: req.partner!.name,
      });
      res.status(201).json({ dispute });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * GET /v1/partner/categories
 */
router.get('/categories', requirePartnerAuth, async (_req, res, next) => {
  try {
    const items = await Category.find({ isActive: true, level: 1 })
      .sort({ sortOrder: 1, name: 1 })
      .select('_id name slug')
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/partner/stores/:storeId/products
 * Allows store owners/managers to list a new product with an image directly into their store inventory.
 */
router.post(
  '/stores/:storeId/products',
  requirePartnerAuth,
  validate({
    body: z
      .object({
        name: z.string().trim().min(2).max(120),
        brand: z.string().trim().min(1).max(80).default('Local'),
        categoryId: z.string().min(1),
        packSize: z.string().trim().min(1).max(40),
        unit: z.string().trim().min(1).max(20).default('pcs'),
        mrp: z.number().positive(),
        sellingPrice: z.number().positive(),
        gstPercent: z.number().int().min(0).max(28).default(5),
        stock: z.number().int().min(0).default(20),
        imageDataUrl: z.string().optional(),
        imageUrl: z.string().trim().optional(),
      })
      .refine((d) => d.sellingPrice <= d.mrp, {
        message: 'Selling price cannot exceed MRP',
        path: ['sellingPrice'],
      }),
  }),
  async (req, res, next) => {
    try {
      const storeId = String(req.params.storeId);
      if (!req.partner!.storeIds.includes(storeId)) return next(Errors.forbidden());
      if (req.partner!.role === 'picker') {
        return next(Errors.forbidden('Pickers cannot list new products'));
      }

      const cat = await Category.findById(req.body.categoryId).lean();
      if (!cat) return next(Errors.notFound('Category not found'));

      let finalImage = `/images/products/${cat.slug}.jpg`;
      if (req.body.imageDataUrl && req.body.imageDataUrl.startsWith('data:image/')) {
        const stored = await storageProvider.putDataUrl(req.body.imageDataUrl, 'product');
        // 5-year signed path for product imagery
        finalImage = storageProvider.getSignedPath(stored.key, 60 * 60 * 24 * 365 * 5);
      } else if (req.body.imageUrl) {
        finalImage = req.body.imageUrl;
      }

      const sku = `PRT-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 5)
        .toUpperCase()}`;

      const product = await Product.create({
        sku,
        name: req.body.name,
        brand: req.body.brand,
        categoryId: cat._id,
        packSize: req.body.packSize,
        unit: req.body.unit,
        mrp: req.body.mrp,
        sellingPrice: req.body.sellingPrice,
        gstPercent: req.body.gstPercent,
        images: [finalImage],
        status: 'active',
      });

      const inventory = await InventoryItem.create({
        storeId,
        productId: product._id,
        onHand: req.body.stock,
        reserved: 0,
        reorderLevel: 5,
        isAvailable: req.body.stock > 0,
        lastCountedAt: new Date(),
      });

      await recordAudit({
        actorId: req.partner!.id,
        actorName: req.partner!.name,
        actorRole: `partner_${req.partner!.role}`,
        event: 'partner_create_product',
        objectType: 'Product',
        objectId: product._id.toString(),
        after: { sku, name: product.name, storeId, stock: req.body.stock },
      });

      res.status(201).json({ product, inventory });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/device-token',
  requirePartnerAuth,
  validate({
    body: z.object({
      token: z.string().min(10).max(512),
      platform: z.enum(['android', 'ios', 'web']).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      await registerDeviceToken(req.partner!.id, 'partner', req.body.token, req.body.platform ?? 'android');
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/device-token', requirePartnerAuth, async (req, res, next) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token : undefined;
    await unregisterDeviceToken(req.partner!.id, 'partner', token);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/delete-account', requirePartnerAuth, async (req, res, next) => {
  try {
    const staff = await StaffUser.findById(req.partner!.id);
    if (!staff) return next(Errors.notFound('Partner'));

    if (staff.onDuty) {
      return next(Errors.badRequest('End your active shift before deleting your account'));
    }

    const openOrder = await Order.findOne({
      storeId: { $in: staff.storeIds },
      status: {
        $in: ['placed', 'accepted_by_store', 'packing', 'packed', 'rider_assigned', 'picked_up', 'out_for_delivery'],
      },
    });
    if (openOrder) {
      return next(Errors.badRequest('Cannot delete account while store orders are open'));
    }

    const firebaseUid = staff.firebaseUid;
    await StaffUser.findByIdAndUpdate(staff.id, {
      $set: {
        name: 'Deleted Partner',
        isActive: false,
        onDuty: false,
      },
      $unset: {
        phone: 1,
        email: 1,
        firebaseUid: 1,
        pendingOtp: 1,
        pendingOtpExpiresAt: 1,
      },
    });

    await Promise.all([
      RefreshToken.deleteMany({ subjectId: staff.id, subjectType: 'partner' }),
      DeviceToken.deleteMany({ subjectId: staff.id, subjectType: 'partner' }),
      deleteFirebaseUserByUid(firebaseUid),
    ]);

    clearRoleAuthCookies(res, 'partner');
    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

export default router;
