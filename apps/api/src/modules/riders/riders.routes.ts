import { Router } from 'express';
import { z } from 'zod';
import { mandatoryReasonSchema } from '@firststore/shared';
import { Rider } from '../../models/Rider';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { Errors } from '../../utils/errors';
import { recordAudit } from '../../utils/audit';

const router = Router();

router.get('/', requireAuth, requireModule('riders'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.city === 'string' && req.query.city) filter.city = req.query.city;
    if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = req.query.search.trim();
      filter.$or = [
        { name: new RegExp(q, 'i') },
        { phone: new RegExp(q, 'i') },
        { riderCode: new RegExp(q, 'i') },
      ];
    }

    const items = await Rider.find(filter)
      .populate('assignedStoreId', 'name code city')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id/action',
  requireAuth,
  requireModule('riders', true),
  validate({
    body: z.object({
      action: z.enum(['approve', 'block', 'unblock', 'add_strike', 'clear_cash']),
      reason: mandatoryReasonSchema.optional(),
      depositAmount: z.number().positive().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const rider = await Rider.findById(req.params.id);
      if (!rider) return next(Errors.notFound('Rider'));

      const { action, reason, depositAmount } = req.body;
      const prev = { status: rider.status, strikes: rider.strikes, cashHeld: rider.cashHeld };

      if (action === 'approve') {
        rider.status = 'active';
      } else if (action === 'block') {
        if (!reason) return next(Errors.badRequest('Reason is required to block a rider'));
        rider.status = 'blocked';
        rider.availability = 'offline';
        rider.blockReason = reason;
      } else if (action === 'unblock') {
        if (!reason) return next(Errors.badRequest('Reason is required to unblock a rider'));
        rider.status = 'active';
        rider.blockReason = undefined;
      } else if (action === 'add_strike') {
        rider.strikes += 1;
        if (rider.strikes >= 3) {
          rider.status = 'blocked';
          rider.availability = 'offline';
          rider.blockReason = '3 strikes reached';
        }
      } else if (action === 'clear_cash') {
        const amt = depositAmount ?? rider.cashHeld;
        rider.cashHeld = Math.max(0, rider.cashHeld - amt);
      }

      await rider.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: `rider_${action}`,
        objectType: 'Rider',
        objectId: rider.id,
        before: prev,
        after: { status: rider.status, strikes: rider.strikes, cashHeld: rider.cashHeld },
        reason,
        req,
      });

      res.json({ rider });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
