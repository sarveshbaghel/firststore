'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { formatINR } from '@firststore/shared';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/customer-context';
import { CustomerShell } from '@/components/CustomerShell';

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, store, customer, token, clearCart, isOnline } = useCustomer();

  const [paymentMode, setPaymentMode] = useState<'upi' | 'card' | 'netbanking' | 'wallet' | 'cod'>('upi');
  const [useWallet, setUseWallet] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);
  const [placedOrderNum, setPlacedOrderNum] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    if (!token) {
      router.replace('/cart');
    }
  }, [token, router]);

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

  async function handlePay() {
    if (processing || !isOnline || !store?.id) return;
    setProcessing(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/customer/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          storeId: store.id,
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
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Payment failed');

      clearCart();
      setPlacedOrderId(data.order._id);
      setPlacedOrderNum(data.order.orderNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed');
    } finally {
      setProcessing(false);
    }
  }

  if (placedOrderId) {
    return (
      <CustomerShell hideCartBar>
        <div className="p-8 text-center space-y-4 mt-10">
          <div className="w-16 h-16 rounded-full bg-brand-100 text-brand-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h1 className="text-2xl font-bold text-brand-900">Order Placed!</h1>
          <p className="text-sm text-brand-600">
            Order <strong>{placedOrderNum}</strong> is arriving in {store?.etaMins ?? 12} minutes.
          </p>
          <button
            onClick={() => router.replace(`/orders/${placedOrderId}`)}
            className="w-full py-3.5 rounded-xl bg-brand-600 text-white font-bold text-sm"
          >
            Track Order Live
          </button>
        </div>
      </CustomerShell>
    );
  }

  const approxTotal = cart.reduce((s, i) => s + i.sellingPrice * i.qty, 0) + (Number(meta.tip) || 0);

  return (
    <CustomerShell hideCartBar>
      <header className="bg-white border-b border-brand-200 p-4 flex items-center gap-3">
        <button onClick={() => router.back()} className="p-1.5 rounded-full hover:bg-brand-100">
          <ArrowLeft className="w-5 h-5 text-brand-900" />
        </button>
        <h1 className="font-bold text-brand-900 text-base">Checkout & Payment</h1>
      </header>

      <div className="p-4 space-y-4">
        <div className="bg-white rounded-2xl border border-brand-200 p-4 text-xs">
          <div className="font-bold text-brand-900 mb-1">Delivering to</div>
          <div className="text-brand-600">
            {addr.house}, {addr.street}, {addr.city}
          </div>
        </div>

        {(customer?.walletBalance ?? 0) > 0 && (
          <label className="bg-white rounded-2xl border border-brand-200 p-4 flex items-center justify-between text-sm">
            <span>
              Use FirstStore Wallet ({formatINR(customer?.walletBalance ?? 0)})
            </span>
            <input
              type="checkbox"
              checked={useWallet}
              onChange={(e) => setUseWallet(e.target.checked)}
            />
          </label>
        )}

        <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-2.5">
          <div className="text-sm font-bold text-brand-900">Payment Method</div>
          {[
            { id: 'upi', label: 'UPI (GPay, PhonePe, Paytm) — Recommended' },
            { id: 'card', label: 'Credit / Debit Card' },
            { id: 'netbanking', label: 'Net Banking' },
            { id: 'wallet', label: 'FirstStore Wallet' },
            { id: 'cod', label: 'Cash on Delivery (Max ₹2,000 — Keep exact change)' },
          ].map((m) => (
            <label
              key={m.id}
              className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer text-xs font-medium ${
                paymentMode === m.id
                  ? 'border-brand-600 bg-brand-50 text-brand-900'
                  : 'border-brand-200 text-brand-700'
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
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        <button
          disabled={processing || !isOnline}
          onClick={handlePay}
          className="w-full py-3.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-brand-200 text-white font-bold text-sm flex items-center justify-center gap-2"
        >
          <ShieldCheck className="w-4 h-4" />
          {processing ? 'Confirming your payment...' : `Pay ${formatINR(approxTotal)}+`}
        </button>
      </div>
    </CustomerShell>
  );
}
