import { Router } from 'express';
import { z } from 'zod';
import { mandatoryReasonSchema } from '@firststore/shared';
import { Customer } from '../../models/Customer';
import { Order } from '../../models/Order';
import { Refund } from '../../models/Refund';
import { SupportTicket } from '../../models/SupportTicket';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { Errors } from '../../utils/errors';
import { escapeRegex } from '../../utils/sanitize';
import { recordAudit } from '../../utils/audit';

const router = Router();

router.get('/', requireAuth, requireModule('orders'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = escapeRegex(req.query.search.trim());
      filter.$or = [{ name: new RegExp(q, 'i') }, { phone: new RegExp(q, 'i') }];
    }

    const items = await Customer.find(filter).sort({ createdAt: -1 }).limit(50).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, requireModule('orders'), async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.params.id).lean();
    if (!customer) return next(Errors.notFound('Customer'));

    const [orders, refunds, tickets] = await Promise.all([
      Order.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(20).lean(),
      Refund.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(20).lean(),
      SupportTicket.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);

    res.json({ customer, orders, refunds, tickets });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/wallet-adjust',
  requireAuth,
  requireModule('orders', true),
  validate({
    body: z.object({
      amount: z.number().positive(),
      type: z.enum(['credit', 'debit']),
      reason: mandatoryReasonSchema,
    }),
  }),
  async (req, res, next) => {
    try {
      const customer = await Customer.findById(req.params.id);
      if (!customer) return next(Errors.notFound('Customer'));

      const prevBal = customer.walletBalance;
      if (req.body.type === 'debit' && prevBal < req.body.amount) {
        return next(Errors.badRequest('Insufficient wallet balance'));
      }

      customer.walletBalance =
        req.body.type === 'credit' ? prevBal + req.body.amount : prevBal - req.body.amount;
      customer.walletHistory.push({
        amount: req.body.amount,
        type: req.body.type,
        reason: req.body.reason,
        actor: req.user!.name,
        at: new Date(),
      });
      await customer.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'customer_wallet_adjusted',
        objectType: 'Customer',
        objectId: customer.id,
        before: { walletBalance: prevBal },
        after: { walletBalance: customer.walletBalance },
        reason: req.body.reason,
        req,
      });

      res.json({ customer });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/block',
  requireAuth,
  requireModule('orders', true),
  validate({
    body: z.object({
      isBlocked: z.boolean(),
      reason: mandatoryReasonSchema,
    }),
  }),
  async (req, res, next) => {
    try {
      const customer = await Customer.findById(req.params.id);
      if (!customer) return next(Errors.notFound('Customer'));

      customer.isBlocked = req.body.isBlocked;
      customer.blockReason = req.body.isBlocked ? req.body.reason : undefined;
      await customer.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: req.body.isBlocked ? 'customer_blocked' : 'customer_unblocked',
        objectType: 'Customer',
        objectId: customer.id,
        reason: req.body.reason,
        req,
      });

      res.json({ customer });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id/fraud-score', requireAuth, requireModule('orders'), async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.params.id).lean();
    if (!customer) return next(Errors.notFound('Customer'));
    const [totalCod, codRefusals] = await Promise.all([
      Order.countDocuments({ customerId: customer._id, paymentMode: 'cod' }),
      Order.countDocuments({
        customerId: customer._id,
        status: 'delivery_failed',
        'deliveryFailure.reason': 'customer_refused',
      }),
    ]);
    const score = Math.min(100, codRefusals * 30);
    const riskTier = score >= 60 ? 'high' : score >= 30 ? 'medium' : 'low';
    res.json({ customerId: customer._id, totalCod, codRefusals, score, riskTier });
  } catch (err) {
    next(err);
  }
});

export default router;
