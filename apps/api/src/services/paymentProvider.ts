import crypto from 'crypto';
import Razorpay from 'razorpay';
import { env } from '../config/env';

export interface PaymentOrderResult {
  orderId: string;
  amountPaise: number;
  currency: string;
  keyId: string;
}

export interface RefundResult {
  refundId: string;
  status: 'processed' | 'pending';
}

export interface PaymentProvider {
  createOrder(amountInr: number, receipt: string): Promise<PaymentOrderResult>;
  verifyPaymentSignature(orderId: string, paymentId: string, signature: string): boolean;
  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean;
  createRefund(paymentId: string, amountInr: number, note?: string): Promise<RefundResult>;
}

class RazorpayPaymentProvider implements PaymentProvider {
  async createOrder(amountInr: number, receipt: string): Promise<PaymentOrderResult> {
    const amountPaise = Math.round(amountInr * 100);
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      return {
        orderId: `order_test_${Date.now()}`,
        amountPaise,
        currency: 'INR',
        keyId: 'rzp_test_placeholder',
      };
    }
    const razorpay = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
    const rzpOrder = await razorpay.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt,
    });
    return {
      orderId: rzpOrder.id,
      amountPaise: Number(rzpOrder.amount),
      currency: rzpOrder.currency,
      keyId: env.RAZORPAY_KEY_ID,
    };
  }

  verifyPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
    if (!env.RAZORPAY_KEY_SECRET) return env.NODE_ENV !== 'production';
    const expected = crypto
      .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
    const bufA = Buffer.from(expected);
    const bufB = Buffer.from(signature || '');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  }

  verifyWebhookSignature(rawBody: Buffer, signature: string): boolean {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || env.RAZORPAY_KEY_SECRET;
    if (!secret) return false;
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const bufA = Buffer.from(expected);
    const bufB = Buffer.from(signature || '');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  }

  async createRefund(paymentId: string, amountInr: number, note?: string): Promise<RefundResult> {
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET || !paymentId || paymentId.startsWith('pay_test_')) {
      return { refundId: `rfnd_test_${Date.now().toString().slice(-8)}`, status: 'processed' };
    }
    const razorpay = new Razorpay({
      key_id: env.RAZORPAY_KEY_ID,
      key_secret: env.RAZORPAY_KEY_SECRET,
    });
    const res = await razorpay.payments.refund(paymentId, {
      amount: Math.round(amountInr * 100),
      notes: note ? { reason: note } : undefined,
    });
    return { refundId: res.id, status: 'processed' };
  }
}

export const paymentProvider: PaymentProvider = new RazorpayPaymentProvider();
