import { Router } from 'express';
import { z } from 'zod';
import { mandatoryReasonSchema } from '@firststore/shared';
import { Settlement } from '../../models/Settlement';
import { Franchise } from '../../models/Franchise';
import { Store } from '../../models/Store';
import { Order } from '../../models/Order';
import { Refund } from '../../models/Refund';
import { Rider } from '../../models/Rider';
import { computeCodLedgerBalance } from '../../models/RiderOps';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { idempotencyGuard } from '../../middleware/idempotency';
import { Errors } from '../../utils/errors';
import { recordAudit } from '../../utils/audit';

const router = Router();

router.get('/reconciliation', requireAuth, requireModule('payouts'), async (_req, res, next) => {
  try {
    const [riders, settlements] = await Promise.all([
      Rider.find().select('riderCode name cashHeld').limit(100).lean(),
      Settlement.find().sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    const codMismatches = [];
    for (const r of riders) {
      const ledgerBalance = await computeCodLedgerBalance(r._id);
      if (r.cashHeld !== ledgerBalance) {
        codMismatches.push({
          type: 'COD_BALANCE_MISMATCH',
          riderId: r._id,
          riderCode: r.riderCode,
          name: r.name,
          cashHeld: r.cashHeld,
          ledgerBalance,
        });
      }
    }

    const settlementMismatches = settlements
      .filter((s) => {
        const expected = Math.max(0, s.grossSales - s.platformFee - s.refunds - s.penalties + s.incentives);
        return Math.abs(expected - s.netPayable) > 1;
      })
      .map((s) => ({
        type: 'SETTLEMENT_MATH_MISMATCH',
        batchNumber: s.batchNumber,
        netPayable: s.netPayable,
      }));

    res.json({
      codMismatches,
      settlementMismatches,
      totalMismatches: codMismatches.length + settlementMismatches.length,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, requireModule('payouts'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;

    const items = await Settlement.find(filter)
      .populate('franchiseId', 'franchiseCode ownerName businessName city')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/settlements/generate
 * Generates weekly settlement batches from delivered orders & processed refunds (PRD 11.14 & AD-08).
 */
router.post(
  '/generate',
  requireAuth,
  requireModule('payouts', true),
  idempotencyGuard,
  async (req, res, next) => {
    try {
      const periodEnd = new Date();
      const periodStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const franchises = await Franchise.find({ status: 'active' }).lean();
      const created = [];

      for (const f of franchises) {
        const stores = await Store.find({ franchiseId: f._id }).select('_id').lean();
        const storeIds = stores.map((s) => s._id);
        if (storeIds.length === 0) continue;

        const orders = await Order.find({
          storeId: { $in: storeIds },
          status: 'delivered',
          createdAt: { $gte: periodStart, $lte: periodEnd },
        }).lean();

        const grossSales = orders.reduce((sum, o) => sum + o.bill.grandTotal, 0);
        const platformFee = orders.length * (f.platformFeeAmount || 15);

        const refundAgg = await Refund.aggregate([
          {
            $match: {
              storeId: { $in: storeIds },
              status: { $in: ['approved', 'processed'] },
              createdAt: { $gte: periodStart, $lte: periodEnd },
            },
          },
          { $group: { _id: null, total: { $sum: '$amount' } } },
        ]);
        const refunds = refundAgg[0]?.total ?? 0;
        const netPayable = Math.max(0, grossSales - platformFee - refunds);

        const batch = await Settlement.create({
          batchNumber: `STL-${Date.now().toString().slice(-6)}-${f.franchiseCode.slice(-3)}`,
          franchiseId: f._id,
          periodStart,
          periodEnd,
          orderCount: orders.length,
          grossSales,
          platformFee,
          refunds,
          penalties: 0,
          incentives: 0,
          netPayable,
          status: 'draft',
        });
        created.push(batch);
      }

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'settlement_batch_generated',
        objectType: 'Settlement',
        after: { count: created.length },
        req,
      });

      res.status(201).json({ created });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/decision',
  requireAuth,
  requireModule('payouts', true),
  validate({
    body: z.object({
      action: z.enum(['approve', 'release', 'hold']),
      reason: mandatoryReasonSchema.optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const settlement = await Settlement.findById(req.params.id);
      if (!settlement) return next(Errors.notFound('Settlement'));

      if (settlement.status === 'released') {
        return next(Errors.badRequest('Released settlements cannot be modified'));
      }

      const { action, reason } = req.body;
      if (action === 'approve') {
        settlement.status = 'approved';
        settlement.approvedBy = req.user!.name;
      } else if (action === 'release') {
        if (!reason) return next(Errors.badRequest('A reason is required to release a payout'));
        settlement.status = 'released';
        settlement.bankReference = `UTR${Date.now().toString().slice(-10)}`;
        settlement.releasedAt = new Date();
      } else if (action === 'hold') {
        if (!reason) return next(Errors.badRequest('A reason is required to hold a payout'));
        settlement.status = 'on_hold';
        settlement.holdReason = reason;
      }

      await settlement.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: `settlement_${action}`,
        objectType: 'Settlement',
        objectId: settlement.id,
        after: { status: settlement.status, netPayable: settlement.netPayable },
        reason,
        req,
      });

      res.json({ settlement });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
