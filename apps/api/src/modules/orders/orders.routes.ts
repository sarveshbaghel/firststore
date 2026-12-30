import { Router } from 'express';
import { z } from 'zod';
import {
  ALLOWED_ORDER_TRANSITIONS,
  canTransition,
  mandatoryReasonSchema,
  ORDER_STATUSES,
  phoneSchema,
} from '@firststore/shared';
import { Order } from '../../models/Order';
import { Store } from '../../models/Store';
import { Product } from '../../models/Catalogue';
import { InventoryItem } from '../../models/InventoryItem';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { idempotencyGuard } from '../../middleware/idempotency';
import { Errors } from '../../utils/errors';
import { escapeRegex } from '../../utils/sanitize';
import { recordAudit } from '../../utils/audit';
import { getIO } from '../../realtime/socket';
import { sendPushToCustomer, sendPushToStorePartners } from '../../services/pushNotifications';

const router = Router();

const createOrderSchema = z.object({
  storeId: z.string().min(1),
  customerName: z.string().trim().min(2),
  customerPhone: phoneSchema,
  deliveryAddress: z.object({
    house: z.string().trim().min(1),
    street: z.string().optional(),
    landmark: z.string().optional(),
    city: z.string().trim().min(2),
    lat: z.number(),
    lng: z.number(),
  }),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        qty: z.number().int().min(1),
      })
    )
    .min(1),
  paymentMode: z.enum(['upi', 'card', 'netbanking', 'wallet', 'cod']),
  tip: z.number().min(0).default(0),
});

router.get('/', requireAuth, requireModule('orders'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
    if (typeof req.query.storeId === 'string' && req.query.storeId) filter.storeId = req.query.storeId;
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = escapeRegex(req.query.search.trim());
      filter.$or = [{ orderNumber: new RegExp(q, 'i') }, { customerPhone: new RegExp(q, 'i') }];
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const [items, total] = await Promise.all([
      Order.find(filter)
        .populate('storeId', 'name code city')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Order.countDocuments(filter),
    ]);

    res.json({ items, total, page, limit });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, requireModule('orders'), async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id).populate('storeId', 'name code city address').lean();
    if (!order) return next(Errors.notFound('Order'));
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/orders
 * Creates an order with idempotency protection and atomic stock reservation (PRD 15.4 & 15.6).
 */
router.post('/', idempotencyGuard, validate({ body: createOrderSchema }), async (req, res, next) => {
  try {
    const store = await Store.findById(req.body.storeId);
    if (!store || !['open', 'busy'].includes(store.status)) {
      return next(Errors.badRequest('Selected store is currently closed'));
    }

    const productIds = req.body.items.map((i: { productId: string }) => i.productId);
    const products = await Product.find({ _id: { $in: productIds }, status: 'active' }).lean();
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    let itemTotal = 0;
    let discount = 0;
    let gstTotal = 0;
    const orderItems = [];

    for (const reqItem of req.body.items as { productId: string; qty: number }[]) {
      const prod = productMap.get(reqItem.productId);
      if (!prod) {
        return next(Errors.badRequest('One or more items in your cart are unavailable'));
      }

      // Atomic stock reservation check
      const inv = await InventoryItem.findOneAndUpdate(
        {
          storeId: store._id,
          productId: prod._id,
          isAvailable: true,
          $expr: { $gte: [{ $subtract: ['$onHand', '$reserved'] }, reqItem.qty] },
        },
        { $inc: { reserved: reqItem.qty } },
        { new: true }
      );

      if (!inv) {
        return next(Errors.conflict(`${prod.name} is out of stock at this store`));
      }

      const lineTotal = prod.sellingPrice * reqItem.qty;
      const lineMrp = prod.mrp * reqItem.qty;
      itemTotal += lineTotal;
      discount += Math.max(0, lineMrp - lineTotal);
      gstTotal += Math.round((lineTotal * prod.gstPercent) / (100 + prod.gstPercent));

      orderItems.push({
        productId: prod._id,
        sku: prod.sku,
        name: prod.name,
        packSize: prod.packSize,
        qty: reqItem.qty,
        mrp: prod.mrp,
        unitPrice: prod.sellingPrice,
        gstPercent: prod.gstPercent,
        status: 'pending' as const,
      });
    }

    if (itemTotal < store.minOrderValue) {
      return next(Errors.badRequest(`Minimum order value is ₹${store.minOrderValue}`));
    }

    const deliveryFee = itemTotal >= store.freeDeliveryThreshold ? 0 : store.deliveryFee;
    const handlingFee = 5;
    const grandTotal = Math.round(itemTotal + deliveryFee + handlingFee + req.body.tip);
    const orderNumber = `FS-${Date.now().toString().slice(-8)}`;
    const handoverCode = Math.floor(1000 + Math.random() * 9000).toString();
    const deliveryOtp = Math.floor(1000 + Math.random() * 9000).toString();
    const etaMins = store.packingTimeTargetMins + 9 + (store.status === 'busy' ? store.busyExtraMins : 0);

    const order = await Order.create({
      orderNumber,
      customerName: req.body.customerName,
      customerPhone: req.body.customerPhone,
      storeId: store._id,
      deliveryAddress: req.body.deliveryAddress,
      items: orderItems,
      bill: {
        itemTotal,
        discount,
        couponDiscount: 0,
        deliveryFee,
        handlingFee,
        surgeFee: 0,
        gstTotal,
        tip: req.body.tip,
        grandTotal,
      },
      paymentMode: req.body.paymentMode,
      paymentStatus: req.body.paymentMode === 'cod' ? 'pending' : 'paid',
      status: 'placed',
      handoverCode,
      deliveryOtp,
      etaAt: new Date(Date.now() + etaMins * 60 * 1000),
      timeline: [{ status: 'placed', actor: 'customer', at: new Date() }],
      idempotencyKey:
        typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : undefined,
    });

    getIO()?.to('admin').emit('order:created', { orderId: order.id, orderNumber, storeId: store.id });
    getIO()?.to(`store:${store.id}`).emit('order:new', { order });
    sendPushToStorePartners(store.id, {
      title: `New order #${orderNumber}`,
      body: `₹${order.bill.grandTotal} • ${order.items.length} item(s)`,
      orderId: order.id,
    }).catch(() => {});

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/:id/status',
  requireAuth,
  requireModule('orders', true),
  validate({
    body: z.object({
      status: z.enum(ORDER_STATUSES),
      reason: mandatoryReasonSchema.optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const order = await Order.findById(req.params.id);
      if (!order) return next(Errors.notFound('Order'));

      const nextStatus = req.body.status;
      if (!canTransition(ALLOWED_ORDER_TRANSITIONS, order.status, nextStatus)) {
        return next(Errors.badRequest(`Cannot transition order from ${order.status} to ${nextStatus}`));
      }

      if (nextStatus === 'cancelled_by_admin' && !req.body.reason) {
        return next(Errors.badRequest('A reason is required to cancel an order'));
      }

      const prevStatus = order.status;
      order.status = nextStatus;
      if (nextStatus === 'delivered') {
        order.deliveredAt = new Date();
      }
      order.timeline.push({
        status: nextStatus,
        actor: `${req.user!.name} (${req.user!.role})`,
        reason: req.body.reason,
        at: new Date(),
      });
      await order.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'order_status_changed',
        objectType: 'Order',
        objectId: order.id,
        before: { status: prevStatus },
        after: { status: nextStatus },
        reason: req.body.reason,
        req,
      });

      getIO()?.to('admin').emit('order:updated', { orderId: order.id, status: nextStatus });
      getIO()?.to(`order:${order.id}`).emit('order:status', { status: nextStatus });
      if (order.customerId) {
        sendPushToCustomer(order.customerId.toString(), {
          title: `Order #${order.orderNumber} update`,
          body: `Status: ${nextStatus.replace(/_/g, ' ')}`,
          orderId: order.id,
          status: nextStatus,
        }).catch(() => {});
      }

      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
