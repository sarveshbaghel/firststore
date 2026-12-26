import crypto from 'crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { adminPasswordSchema, emailSchema } from '@firststore/shared';
import { AdminUser } from '../../models/AdminUser';
import { allowDevOtp, env } from '../../config/env';
import { Errors } from '../../utils/errors';
import { validate } from '../../middleware/validate';
import { requireAuth } from '../../middleware/auth';
import { recordAudit } from '../../utils/audit';
import {
  issueTokenPair,
  revokeAllSubjectTokens,
  revokeRefreshToken,
  rotateRefreshToken,
} from '../../utils/tokens';
import { verifyFirebaseIdToken } from '../../utils/firebaseAuth';

const router = Router();

const adminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test' && process.env.FORCE_RATE_LIMIT !== '1',
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

const verifyOtpSchema = z.object({
  challengeToken: z.string().min(1),
  otp: z.string().regex(/^\d{6}$/, 'Enter a 6-digit code'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: adminPasswordSchema,
});

function signTokens(user: {
  id: string;
  email: string;
  name: string;
  role: string;
  assignedRegions: string[];
}) {
  const payload = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    assignedRegions: user.assignedRegions,
  };
  const accessToken = jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
  const refreshToken = jwt.sign({ id: user.id }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
  return { accessToken, refreshToken };
}

/**
 * POST /v1/auth/login
 * Step 1: Email + password check with 5-attempt / 15-minute lockout (PRD 11.3 & 16.2).
 */
router.post('/login', adminAuthLimiter, validate({ body: loginSchema }), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await AdminUser.findOne({ email: email.toLowerCase() });

    if (!user || user.status === 'deactivated') {
      return next(Errors.unauthorized('Email or password is incorrect'));
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      return next(Errors.locked('Account locked for 15 minutes due to failed attempts'));
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
        await recordAudit({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          event: 'account_locked',
          objectType: 'AdminUser',
          objectId: user.id,
          req,
        });
      } else {
        await recordAudit({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          event: 'login_failed',
          objectType: 'AdminUser',
          objectId: user.id,
          req,
        });
      }
      await user.save();
      return next(Errors.unauthorized('Email or password is incorrect'));
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;

    // Generate 6-digit OTP for mandatory 2-step verification (PRD 11.3)
    const otp = !allowDevOtp
      ? Math.floor(100000 + Math.random() * 900000).toString()
      : '123456';
    user.pendingOtp = otp;
    user.pendingOtpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    await user.save();

    const challengeToken = jwt.sign({ id: user.id, purpose: '2fa' }, env.JWT_ACCESS_SECRET, {
      expiresIn: '5m',
    });

    res.json({
      requiresTwoStep: true,
      challengeToken,
      // Returned when ALLOW_DEV_OTP=true or in non-production
      ...(allowDevOtp ? { devOtp: otp } : {}),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/auth/verify-otp
 * Step 2: Verify 6-digit OTP and issue JWT access + refresh tokens.
 */
router.post('/verify-otp', adminAuthLimiter, validate({ body: verifyOtpSchema }), async (req, res, next) => {
  try {
    const { challengeToken, otp } = req.body;
    let decoded: { id: string; purpose?: string };
    try {
      decoded = jwt.verify(challengeToken, env.JWT_ACCESS_SECRET) as { id: string; purpose?: string };
    } catch {
      return next(Errors.unauthorized('OTP expired. Resend'));
    }

    if (decoded.purpose !== '2fa') {
      return next(Errors.unauthorized('Invalid challenge token'));
    }

    const user = await AdminUser.findById(decoded.id);
    if (!user) return next(Errors.unauthorized());

    if (!user.pendingOtp || !user.pendingOtpExpiresAt || user.pendingOtpExpiresAt < new Date()) {
      return next(Errors.badRequest('OTP expired. Resend'));
    }

    if (user.pendingOtp !== otp) {
      user.failedLoginAttempts += 1;
      const attemptsLeft = Math.max(0, 5 - user.failedLoginAttempts);
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      }
      await user.save();
      return next(Errors.unauthorized(`Incorrect OTP. ${attemptsLeft} attempts left`));
    }

    user.pendingOtp = undefined;
    user.pendingOtpExpiresAt = undefined;
    user.failedLoginAttempts = 0;
    user.lastLoginAt = new Date();
    if (user.status === 'invited') {
      user.status = 'active';
    }
    await user.save();

    await recordAudit({
      actorId: user.id,
      actorName: user.name,
      actorRole: user.role,
      event: 'login_success',
      objectType: 'AdminUser',
      objectId: user.id,
      req,
    });

    const tokens = await issueTokenPair(user.id, 'admin', {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      assignedRegions: user.assignedRegions,
    });

    res.json({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        phone: user.phone,
        role: user.role,
        assignedRegions: user.assignedRegions,
        mustChangePassword: user.mustChangePassword,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/refresh',
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken, 'admin', async (id) => {
        const user = await AdminUser.findById(id).lean();
        if (!user || user.status !== 'active') return null;
        return {
          id: user._id.toString(),
          email: user.email,
          name: user.name,
          role: user.role,
          assignedRegions: user.assignedRegions,
        };
      });
      res.json(tokens);
    } catch (err) {
      next(err);
    }
  }
);

router.post('/logout', async (req, res, next) => {
  try {
    if (typeof req.body?.refreshToken === 'string') {
      await revokeRefreshToken(req.body.refreshToken);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/firebase',
  validate({ body: z.object({ idToken: z.string().min(20) }) }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      const user = fb.email
        ? await AdminUser.findOne({ email: fb.email })
        : fb.phone
        ? await AdminUser.findOne({ phone: fb.phone })
        : null;

      if (!user || user.status === 'deactivated') {
        return next(Errors.forbidden('No active Admin account matches this Firebase user'));
      }

      user.lastLoginAt = new Date();
      if (user.status === 'invited') user.status = 'active';
      await user.save();

      await recordAudit({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        event: 'login_success_firebase',
        objectType: 'AdminUser',
        objectId: user.id,
        req,
      });

      const tokens = await issueTokenPair(user.id, 'admin', {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        assignedRegions: user.assignedRegions,
      });

      res.json({
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          phone: user.phone,
          role: user.role,
          assignedRegions: user.assignedRegions,
          mustChangePassword: user.mustChangePassword,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await AdminUser.findById(req.user!.id).select('-passwordHash -pendingOtp');
    if (!user) return next(Errors.notFound('AdminUser'));
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/change-password',
  requireAuth,
  validate({ body: changePasswordSchema }),
  async (req, res, next) => {
    try {
      const user = await AdminUser.findById(req.user!.id);
      if (!user) return next(Errors.notFound('AdminUser'));

      const matches = await bcrypt.compare(req.body.currentPassword, user.passwordHash);
      if (!matches) {
        return next(Errors.badRequest('Current password is incorrect'));
      }

      user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
      user.mustChangePassword = false;
      user.passwordChangedAt = new Date();
      await user.save();
      await revokeAllSubjectTokens(user.id, 'admin');

      await recordAudit({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        event: 'password_changed',
        objectType: 'AdminUser',
        objectId: user.id,
        req,
      });

      res.json({ message: 'Password updated successfully' });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /v1/auth/forgot-password
 * Generates a single-use 15-minute reset token (hashed at rest with SHA-256).
 */
router.post(
  '/forgot-password',
  adminAuthLimiter,
  validate({ body: z.object({ email: emailSchema }) }),
  async (req, res, next) => {
    try {
      const user = await AdminUser.findOne({ email: req.body.email.toLowerCase(), status: 'active' });
      let devResetToken: string | undefined;
      if (user) {
        const rawToken = crypto.randomBytes(24).toString('hex');
        user.resetTokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        user.resetTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
        await user.save();
        if (allowDevOtp) devResetToken = rawToken;
      }
      res.json({
        message: 'If that account exists, a password reset link has been sent.',
        ...(devResetToken ? { devResetToken } : {}),
      });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * POST /v1/auth/reset-password
 * Verifies single-use reset token, updates password, and revokes all refresh tokens.
 */
router.post(
  '/reset-password',
  adminAuthLimiter,
  validate({
    body: z.object({
      token: z.string().min(10),
      newPassword: adminPasswordSchema,
    }),
  }),
  async (req, res, next) => {
    try {
      const tokenHash = crypto.createHash('sha256').update(req.body.token).digest('hex');
      const user = await AdminUser.findOne({
        resetTokenHash: tokenHash,
        resetTokenExpiresAt: { $gt: new Date() },
        status: 'active',
      });
      if (!user) {
        return next(Errors.badRequest('Invalid or expired password reset token'));
      }

      user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
      user.resetTokenHash = undefined;
      user.resetTokenExpiresAt = undefined;
      user.failedLoginAttempts = 0;
      user.lockUntil = undefined;
      user.mustChangePassword = false;
      user.passwordChangedAt = new Date();
      await user.save();
      await revokeAllSubjectTokens(user.id, 'admin');

      await recordAudit({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        event: 'password_reset',
        objectType: 'AdminUser',
        objectId: user.id,
        req,
      });

      res.json({ message: 'Password reset successfully' });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
