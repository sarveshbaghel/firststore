'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { formatINR } from '@firststore/shared';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/shop/customer-context';
import { trackBeginCheckout, trackPurchase } from '@/lib/shop/analytics';
import { CustomerShell } from '@/components/shop/CustomerShell';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, store, customer, checkingSession, signedIn, clearCart, isOnline } = useCustomer();

  const [paymentMode, setPaymentMode] = useState<'upi' | 'card' | 'netbanking' | 'wallet' | 'cod'>(
    'upi'
  );
  const [useWallet, setUseWallet] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);
  const [placedOrderNum, setPlacedOrderNum] = useState<string | null>(null);
  const [idempotencyKey] = useState(
    () => `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );

  useEffect(() => {
    if (!checkingSession && !signedIn) {
      router.replace('/shop/cart');
    }
  }, [checkingSession, signedIn, router]);

  const meta =
    typeof window !== 'undefined'
      ? JSON.parse(sessionStorage.getItem('fs_checkout_meta') || '{}')
      : {};

  const addr = customer?.addresses?.[0] || {
    house: 'Flat 101',
    street: 'Malviya Nagar',
    city: store?.city || 'Jaipur',
    lat: 26.8549,
    lng: 75.8189,
  };

  const itemTotal = cart.reduce((s, i) => s + i.sellingPrice * i.qty, 0);
  const deliveryFee =
    itemTotal >= (store?.freeDeliveryThreshold ?? 199) ? 0 : (store?.deliveryFee ?? 25);
  const handlingFee = itemTotal > 0 ? 5 : 0;
  const grandTotal = Math.max(0, Math.round(itemTotal + deliveryFee + handlingFee + (Number(meta.tip) || 0)));

  async function finalizeOrder(razorpayPayment?: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) {
    const res = await apiRequest(`${API_BASE}/customer/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        storeId: store?.id,
        deliveryAddress: {
          house: addr.house,
          street: addr.street,
          city: addr.city,
          lat: addr.lat,
          lng: addr.lng,
        },
        items: cart.map((c) => ({ productId: c.productId, qty: c.qty })),
        paymentMode,
        couponCode: meta.couponCode || undefined,
        useWallet,
        instructions: meta.instructions || undefined,
        leaveAtDoor: Boolean(meta.leaveAtDoor),
        tip: Number(meta.tip) || 0,
        razorpayPayment,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Order creation failed');

    clearCart();
    trackPurchase(data.order._id, data.order.bill?.grandTotal ?? grandTotal, paymentMode);
    setPlacedOrderId(data.order._id);
    setPlacedOrderNum(data.order.orderNumber);
  }

  async function handlePay() {
    if (processing || !isOnline || !store?.id) return;
    trackBeginCheckout(grandTotal, cart.length);
    setProcessing(true);
    setError(null);

    try {
      if (paymentMode === 'cod') {
        await finalizeOrder();
        setProcessing(false);
        return;
      }

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        throw new Error('Unable to load Razorpay checkout. Please try again or use COD.');
      }

      const rzpRes = await apiRequest(`${API_BASE}/customer/payments/razorpay-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amount: grandTotal }),
      });
      const rzpData = await rzpRes.json();
      if (!rzpRes.ok) {
        throw new Error(rzpData.message || 'Unable to initiate payment');
      }

      const rzp = new window.Razorpay({
        key: rzpData.keyId,
        amount: rzpData.amount,
        currency: rzpData.currency,
        name: 'FirstStore',
        description: '10–15 Min Grocery Delivery',
        order_id: rzpData.orderId,
        prefill: {
          name: customer?.name || '',
          contact: customer?.phone ? `+91${customer.phone}` : '',
          email: customer?.email || '',
        },
        theme: { color: '#1F7A4D' },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await finalizeOrder(response);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Order confirmation failed');
          } finally {
            setProcessing(false);
          }
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
            setError('Payment cancelled. You can retry or switch to Cash on Delivery.');
          },
        },
      });
      rzp.open();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed');
      setProcessing(false);
    }
  }

  if (placedOrderId) {
    return (
      <CustomerShell hideCartBar>
        <div className="max-w-md mx-auto bg-surface rounded-2xl border border-border p-8 text-center space-y-4 my-10 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-brand-50 text-primary flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h1 className="text-2xl font-bold text-text-primary">Order Placed!</h1>
          <p className="text-sm text-text-secondary">
            Order <strong>{placedOrderNum}</strong> is arriving in {store?.etaMins ?? 12} minutes.
          </p>
          <button
            onClick={() => router.replace(`/shop/orders/${placedOrderId}`)}
            className="w-full py-3.5 rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm"
          >
            Track Order Live
          </button>
        </div>
      </CustomerShell>
    );
  }

  return (
    <CustomerShell hideCartBar>
      <div className="max-w-xl mx-auto space-y-4">
        <div className="flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 rounded-full hover:bg-border/50">
            <ArrowLeft className="w-5 h-5 text-text-primary" />
          </button>
          <h1 className="font-bold text-text-primary text-xl">Checkout & Payment</h1>
        </div>

        <div className="bg-surface rounded-2xl border border-border p-4 text-xs">
          <div className="font-bold text-text-primary mb-1">Delivering to</div>
          <div className="text-text-secondary">
            {addr.house}, {addr.street}, {addr.city}
          </div>
        </div>

        {(customer?.walletBalance ?? 0) > 0 && (
          <label className="bg-surface rounded-2xl border border-border p-4 flex items-center justify-between text-sm">
            <span>Use FirstStore Wallet ({formatINR(customer?.walletBalance ?? 0)})</span>
            <input
              type="checkbox"
              checked={useWallet}
              onChange={(e) => setUseWallet(e.target.checked)}
            />
          </label>
        )}

        <div className="bg-surface rounded-2xl border border-border p-4 space-y-2.5">
          <div className="text-sm font-bold text-text-primary">Payment Method</div>
          {[
            { id: 'upi', label: 'UPI (GPay, PhonePe, Paytm via Razorpay) — Recommended' },
            { id: 'card', label: 'Credit / Debit Card (Razorpay)' },
            { id: 'netbanking', label: 'Net Banking (Razorpay)' },
            { id: 'wallet', label: 'Wallets (Razorpay)' },
            { id: 'cod', label: 'Cash on Delivery (Max ₹2,000 — Keep exact change)' },
          ].map((m) => (
            <label
              key={m.id}
              className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer text-xs font-medium ${
                paymentMode === m.id
                  ? 'border-primary bg-brand-50 text-text-primary'
                  : 'border-border text-text-secondary'
              }`}
            >
              <input
                type="radio"
                name="payMethod"
                checked={paymentMode === m.id}
                onChange={() => setPaymentMode(m.id as typeof paymentMode)}
              />
              <span>{m.label}</span>
            </label>
          ))}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
            {error}
          </div>
        )}

        <button
          disabled={processing || !isOnline}
          onClick={handlePay}
          className="w-full py-3.5 rounded-xl bg-primary hover:bg-primary-dark disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm"
        >
          <ShieldCheck className="w-4 h-4" />
          {processing
            ? 'Confirming your payment...'
            : paymentMode === 'cod'
              ? `Place COD Order · ${formatINR(grandTotal)}`
              : `Pay with Razorpay · ${formatINR(grandTotal)}`}
        </button>
      </div>
    </CustomerShell>
  );
}
