import { Router } from 'express';
import { z } from 'zod';
import { mandatoryReasonSchema } from '@firststore/shared';
import { Refund } from '../../models/Refund';
import { SupportTicket } from '../../models/SupportTicket';
import { Order } from '../../models/Order';
import { Customer } from '../../models/Customer';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { idempotencyGuard } from '../../middleware/idempotency';
import { Errors } from '../../utils/errors';
import { recordAudit } from '../../utils/audit';
import { paymentProvider } from '../../services/paymentProvider';
import { getIO } from '../../realtime/socket';

const router = Router();

const createRefundSchema = z.object({
  orderId: z.string().min(1),
  amount: z.number().positive(),
  type: z.enum(['full', 'partial', 'item_level', 'delivery_fee_only']),
  reason: z.enum(['missing_item', 'damaged', 'expired', 'wrong_item', 'late', 'other']),
  reasonNote: z.string().optional(),
  destination: z.enum(['original_method', 'wallet']).default('original_method'),
});

function getApprovalLimit(role: string): number {
  if (role === 'support') return 300;
  if (role === 'operations') return 1000;
  return Number.POSITIVE_INFINITY; // finance & super_admin
}

router.get('/', requireAuth, requireModule('refunds'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;

    const items = await Refund.find(filter)
      .populate('storeId', 'name code city')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAuth,
  requireModule('refunds', true),
  idempotencyGuard,
  validate({ body: createRefundSchema }),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.body.orderId);
      if (!order) return next(Errors.notFound('Order'));

      const existingRefunds = await Refund.aggregate([
        { $match: { orderId: order._id, status: { $ne: 'rejected' } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]);
      const alreadyRefunded = existingRefunds[0]?.total ?? 0;
      const maxAllowed = Math.max(0, order.bill.grandTotal - alreadyRefunded);

      if (req.body.amount > maxAllowed) {
        return next(
          Errors.validation([
            { field: 'amount', message: `Refund cannot exceed ₹${maxAllowed}` },
          ])
        );
      }

      const limit = getApprovalLimit(req.user!.role);
      const autoApproved = req.body.amount <= limit;

      const refund = await Refund.create({
        refundNumber: `RFD-${Date.now().toString().slice(-6)}`,
        orderId: order._id,
        orderNumber: order.orderNumber,
        customerId: order.customerId,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        storeId: order.storeId,
        amount: req.body.amount,
        type: req.body.type,
        reason: req.body.reason,
        reasonNote: req.body.reasonNote,
        destination: req.body.destination,
        status: autoApproved ? 'approved' : 'requested',
        requestedBy: `${req.user!.name} (${req.user!.role})`,
        approvedBy: autoApproved ? `${req.user!.name} (auto)` : undefined,
      });

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'refund_requested',
        objectType: 'Refund',
        objectId: refund.id,
        after: { amount: refund.amount, status: refund.status, orderNumber: order.orderNumber },
        req,
      });

      res.status(201).json({ refund });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/decision',
  requireAuth,
  requireModule('refunds', true),
  validate({
    body: z.object({
      action: z.enum(['approve', 'process', 'reject']),
      reason: mandatoryReasonSchema.optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const refund = await Refund.findById(req.params.id);
      if (!refund) return next(Errors.notFound('Refund'));

      const { action, reason } = req.body;
      if (action === 'approve') {
        const limit = getApprovalLimit(req.user!.role);
        if (refund.amount > limit) {
          return next(
            Errors.forbidden(`Your role can only approve refunds up to ₹${limit}`)
          );
        }
        refund.status = 'approved';
        refund.approvedBy = `${req.user!.name} (${req.user!.role})`;
      } else if (action === 'process') {
        if (!['finance', 'super_admin'].includes(req.user!.role)) {
          return next(Errors.forbidden('Only Finance or Super Admin can process refunds'));
        }
        if (refund.amount > 2000 && refund.approvedBy?.startsWith(req.user!.name)) {
          return next(
            Errors.forbidden('Maker-checker: a different admin must process refunds above ₹2,000')
          );
        }
        refund.status = 'processed';
        if (refund.destination === 'original_method') {
          const ord = await Order.findById(refund.orderId);
          const gw = await paymentProvider.createRefund(ord?.paymentId || '', refund.amount, refund.reason);
          refund.gatewayRef = gw.refundId;
          if (ord) {
            ord.paymentStatus = 'refunded';
            await ord.save();
          }
        } else {
          refund.gatewayRef = `WLT-${Date.now().toString().slice(-8)}`;
        }

        if (refund.destination === 'wallet' && refund.customerId) {
          await Customer.findByIdAndUpdate(refund.customerId, {
            $inc: { walletBalance: refund.amount },
            $push: {
              walletHistory: {
                amount: refund.amount,
                type: 'credit',
                reason: `Refund ${refund.refundNumber}`,
                actor: req.user!.name,
                at: new Date(),
              },
            },
          });
        }
      } else if (action === 'reject') {
        if (!reason) return next(Errors.badRequest('Rejection reason is required'));
        refund.status = 'rejected';
        refund.reasonNote = reason;
      }

      await refund.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: `refund_${action}`,
        objectType: 'Refund',
        objectId: refund.id,
        after: { status: refund.status, amount: refund.amount },
        reason,
        req,
      });

      res.json({ refund });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/tickets', requireAuth, requireModule('refunds'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;

    const items = await SupportTicket.find(filter).sort({ createdAt: -1 }).limit(100).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.get('/tickets/sla', requireAuth, requireModule('refunds'), async (_req, res, next) => {
  try {
    const tickets = await SupportTicket.find().select('status createdAt firstRespondedAt').lean();
    const responded = tickets.filter((t) => t.firstRespondedAt);
    const avgResponseMins =
      responded.length > 0
        ? Math.round(
            responded.reduce(
              (s, t) =>
                s + (new Date(t.firstRespondedAt!).getTime() - new Date(t.createdAt).getTime()) / 60000,
              0
            ) / responded.length
          )
        : 0;
    res.json({
      total: tickets.length,
      open: tickets.filter((t) => t.status === 'open').length,
      inProgress: tickets.filter((t) => t.status === 'in_progress').length,
      resolved: tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length,
      avgResponseMins,
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/tickets/:id/reply',
  requireAuth,
  requireModule('refunds', true),
  validate({
    body: z.object({
      message: z.string().trim().min(1),
      status: z.enum(['open', 'in_progress', 'waiting_on_customer', 'resolved', 'closed']).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const ticket = await SupportTicket.findById(req.params.id);
      if (!ticket) return next(Errors.notFound('SupportTicket'));

      const msg = {
        sender: `${req.user!.name} (${req.user!.role})`,
        text: req.body.message,
        at: new Date(),
      };
      ticket.messages.push(msg);
      if (!ticket.firstRespondedAt) ticket.firstRespondedAt = new Date();
      if (req.body.status) ticket.status = req.body.status;
      ticket.assigneeName = req.user!.name;
      await ticket.save();

      if (ticket.orderId) {
        getIO()?.to(`order:${ticket.orderId.toString()}`).emit('order:chat', msg);
      }

      res.json({ ticket });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
