import { Router } from 'express';
import { z } from 'zod';
import { mandatoryReasonSchema } from '@firststore/shared';
import { Rider } from '../../models/Rider';
import { Order } from '../../models/Order';
import { AppConfig } from '../../models/PlatformSettings';
import { CodLedgerEntry, SosIncident } from '../../models/RiderOps';
import { getIO } from '../../realtime/socket';
import { getRiderConfig } from '../../services/riderDispatch';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { idempotencyGuard } from '../../middleware/idempotency';
import { Errors } from '../../utils/errors';
import { escapeRegex } from '../../utils/sanitize';
import { recordAudit } from '../../utils/audit';
import { decryptSensitive } from '../../utils/crypto';

const router = Router();

router.get('/', requireAuth, requireModule('riders'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.city === 'string' && req.query.city) filter.city = req.query.city;
    if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = escapeRegex(req.query.search.trim());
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

router.patch(
  '/:id/kyc',
  requireAuth,
  requireModule('riders', true),
  validate({
    body: z.object({
      documentType: z.enum(['id_proof', 'driving_licence', 'vehicle_rc', 'insurance', 'selfie']),
      status: z.enum(['approved', 'rejected']),
      reason: z.string().optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const rider = await Rider.findById(req.params.id);
      if (!rider) return next(Errors.notFound('Rider'));
      const doc = rider.documents.find((d) => d.type === req.body.documentType);
      if (!doc) return next(Errors.notFound('Document'));

      doc.status = req.body.status;
      doc.rejectReason = req.body.status === 'rejected' ? req.body.reason || 'Document rejected' : undefined;
      if (req.body.status === 'rejected') {
        rider.status = 'rejected';
        rider.statusReason = doc.rejectReason;
      } else if (rider.documents.every((d) => d.status === 'approved')) {
        rider.status = 'approved';
        rider.statusReason = undefined;
      }
      await rider.save();

      getIO()?.to(`rider:${rider.id}`).emit('rider:kyc_updated', {
        status: rider.status,
        documentType: req.body.documentType,
        docStatus: req.body.status,
      });

      res.json({ rider });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/sos', requireAuth, requireModule('riders'), async (_req, res, next) => {
  try {
    const items = await SosIncident.find()
      .populate('riderId', 'name phone riderCode city')
      .populate('orderId', 'orderNumber')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/sos/:id',
  requireAuth,
  requireModule('riders', true),
  validate({
    body: z.object({
      action: z.enum(['acknowledge', 'resolve']),
      notes: z.string().max(300).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const inc = await SosIncident.findById(req.params.id);
      if (!inc) return next(Errors.notFound('SosIncident'));

      if (req.body.action === 'acknowledge') {
        inc.status = 'acknowledged';
        inc.acknowledgedBy = req.user!.name;
      } else {
        inc.status = 'resolved';
        inc.resolvedBy = req.user!.name;
      }
      if (req.body.notes) inc.notes = req.body.notes;
      await inc.save();

      res.json({ incident: inc });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/cod-deposits', requireAuth, requireModule('riders'), async (_req, res, next) => {
  try {
    const items = await CodLedgerEntry.find({
      type: 'deposit_requested',
      depositStatus: { $nin: ['confirmed', 'rejected'] },
    })
      .populate('riderId', 'name phone riderCode cashHeld')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/documents/:docType', requireAuth, requireModule('riders'), async (req, res, next) => {
  try {
    const rider = await Rider.findById(req.params.id).lean();
    if (!rider) return next(Errors.notFound('Rider'));
    const doc = rider.documents.find((d) => d.type === req.params.docType);
    if (!doc || !doc.url) return next(Errors.notFound('Document'));

    await recordAudit({
      actorId: req.user!.id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      event: 'identity_doc_accessed',
      objectType: 'Rider',
      objectId: rider._id.toString(),
      after: { docType: doc.type },
      req,
    });

    res.json({ type: doc.type, status: doc.status, url: decryptSensitive(doc.url) });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/cod-deposits/:entryId',
  requireAuth,
  requireModule('riders', true),
  idempotencyGuard,
  validate({ body: z.object({ action: z.enum(['confirm', 'reject']), note: z.string().optional() }) }),
  async (req, res, next) => {
    try {
      const reqEntry = await CodLedgerEntry.findOneAndUpdate(
        {
          _id: req.params.entryId,
          type: 'deposit_requested',
          depositStatus: { $nin: ['confirmed', 'rejected'] },
        },
        { $set: { depositStatus: req.body.action === 'confirm' ? 'confirmed' : 'rejected' } },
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

      if (req.body.action === 'confirm') {
        rider.cashHeld = Math.max(0, rider.cashHeld - reqEntry.amount);
        await rider.save();
        await CodLedgerEntry.create({
          riderId: rider._id,
          type: 'deposit_confirmed',
          amount: reqEntry.amount,
          balanceAfter: rider.cashHeld,
          depositedTo: reqEntry.depositedTo,
          reference: reqEntry.reference,
          note: req.body.note || 'Confirmed by Admin',
          confirmedBy: req.user!.name,
        });
      } else {
        await CodLedgerEntry.create({
          riderId: rider._id,
          type: 'deposit_rejected',
          amount: reqEntry.amount,
          balanceAfter: rider.cashHeld,
          depositedTo: reqEntry.depositedTo,
          note: req.body.note || 'Rejected by Admin',
          confirmedBy: req.user!.name,
        });
      }

      res.json({ ok: true, cashHeld: rider.cashHeld });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/orders/:orderId/assign',
  requireAuth,
  requireModule('riders', true),
  validate({ body: z.object({ riderId: z.string().min(5) }) }),
  async (req, res, next) => {
    try {
      const [order, rider] = await Promise.all([
        Order.findById(req.params.orderId),
        Rider.findById(req.body.riderId),
      ]);
      if (!order) return next(Errors.notFound('Order'));
      if (!rider) return next(Errors.notFound('Rider'));

      if (order.riderId && order.riderId.toString() !== rider.id) {
        await Rider.updateOne(
          { _id: order.riderId },
          { $unset: { onDeliveryOrderId: 1 }, $set: { availability: 'online' } }
        );
        getIO()?.to(`rider:${order.riderId.toString()}`).emit('order:updated', {
          orderId: order.id,
          reassigned: true,
        });
      }

      order.riderId = rider._id as any;
      order.riderSnapshot = { name: rider.name, phone: rider.phone, vehicleNumber: rider.vehicleNumber };
      if (order.status === 'packed') order.status = 'rider_assigned';
      order.dispatchFailed = false;
      order.timeline.push({
        status: order.status,
        actor: `${req.user!.name} (admin)`,
        reason: 'Manual assignment',
        at: new Date(),
      });
      await order.save();

      rider.onDeliveryOrderId = order._id as any;
      rider.availability = 'on_delivery';
      await rider.save();

      getIO()?.to(`rider:${rider.id}`).emit('order:updated', { orderId: order.id, status: order.status });
      getIO()?.to(`order:${order.id}`).emit('order:updated', { orderId: order.id, status: order.status });

      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/config', requireAuth, requireModule('riders'), async (_req, res, next) => {
  try {
    const riderConfig = await getRiderConfig();
    res.json({ rider: riderConfig });
  } catch (err) {
    next(err);
  }
});

router.patch('/config', requireAuth, requireModule('riders', true), async (req, res, next) => {
  try {
    const cfg = await AppConfig.findOneAndUpdate(
      { key: 'global' },
      { $set: { rider: req.body.rider } },
      { upsert: true, new: true }
    ).lean();
    res.json({ rider: cfg?.rider });
  } catch (err) {
    next(err);
  }
});

export default router;
