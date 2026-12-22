import { Router } from 'express';
import { Order } from '../../models/Order';
import { InventoryItem } from '../../models/InventoryItem';
import { paymentProvider } from '../../services/paymentProvider';
import { getIO } from '../../realtime/socket';

const router = Router();

/**
 * POST /v1/webhooks/razorpay
 * Mounted BEFORE express.json() using express.raw({ type: 'application/json' }).
 */
router.post('/razorpay', async (req, res, next) => {
  try {
    const signature = String(req.headers['x-razorpay-signature'] || '');
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));

    if (!paymentProvider.verifyWebhookSignature(rawBody, signature)) {
      res.status(401).json({ code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Invalid webhook signature' });
      return;
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string } } };
    };

    const paymentEntity = event.payload?.payment?.entity;
    const rzpOrderId = paymentEntity?.order_id;
    const rzpPaymentId = paymentEntity?.id;

    if (rzpOrderId) {
      const order = await Order.findOne({ paymentOrderId: rzpOrderId });
      if (order) {
        if (event.event === 'payment.captured' && order.paymentStatus !== 'paid') {
          order.paymentStatus = 'paid';
          if (rzpPaymentId) order.paymentId = rzpPaymentId;
          await order.save();
          getIO()?.to(`order:${order.id}`).emit('order:updated', { orderId: order.id, paymentStatus: 'paid' });
        } else if (event.event === 'payment.failed' && order.paymentStatus === 'pending') {
          order.paymentStatus = 'failed';
          if (order.status === 'placed') {
            order.status = 'cancelled_by_admin';
            order.timeline.push({
              status: 'cancelled_by_admin',
              actor: 'razorpay_webhook',
              reason: 'Payment failed',
              at: new Date(),
            });
            for (const item of order.items) {
              await InventoryItem.updateOne(
                { storeId: order.storeId, productId: item.productId },
                { $inc: { reserved: -item.qty } }
              );
            }
          }
          await order.save();
        }
      }
    }

    res.json({ received: true });
  } catch (err) {
    next(err);
  }
});

export default router;
