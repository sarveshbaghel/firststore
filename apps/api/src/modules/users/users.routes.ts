import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ADMIN_ROLES, adminPasswordSchema, emailSchema, phoneSchema } from '@firststore/shared';
import { AdminUser } from '../../models/AdminUser';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { Errors } from '../../utils/errors';
import { recordAudit } from '../../utils/audit';

const router = Router();

const inviteUserSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(2).max(80),
  phone: phoneSchema,
  role: z.enum(ADMIN_ROLES),
  assignedRegions: z.array(z.string()).default([]),
  temporaryPassword: adminPasswordSchema,
});

router.get('/', requireAuth, requireModule('settings'), async (_req, res, next) => {
  try {
    const items = await AdminUser.find()
      .select('-passwordHash -pendingOtp')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAuth,
  requireModule('settings', true),
  validate({ body: inviteUserSchema }),
  async (req, res, next) => {
    try {
      const passwordHash = await bcrypt.hash(req.body.temporaryPassword, 12);
      const user = await AdminUser.create({
        email: req.body.email.toLowerCase(),
        name: req.body.name,
        phone: req.body.phone,
        role: req.body.role,
        assignedRegions: req.body.assignedRegions,
        passwordHash,
        status: 'invited',
        mustChangePassword: true,
      });

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'admin_user_invited',
        objectType: 'AdminUser',
        objectId: user.id,
        after: { email: user.email, role: user.role },
        req,
      });

      res.status(201).json({
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          status: user.status,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/:id/unlock', requireAuth, requireModule('settings', true), async (req, res, next) => {
  try {
    const user = await AdminUser.findById(req.params.id);
    if (!user) return next(Errors.notFound('AdminUser'));

    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();

    await recordAudit({
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      event: 'admin_user_unlocked',
      objectType: 'AdminUser',
      objectId: user.id,
      req,
    });

    res.json({ message: 'Account unlocked' });
  } catch (err) {
    next(err);
  }
});

export default router;
