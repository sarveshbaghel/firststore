'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatINR } from '@firststore/shared';
import { ArrowLeft, Tag, Trash2, AlertCircle } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/shop/customer-context';
import { CustomerShell } from '@/components/shop/CustomerShell';
import { OtpLoginModal } from '@/components/shop/OtpLoginModal';

interface ValidatedCart {
  storeOpen: boolean;
  minOrderValue: number;
  freeDeliveryThreshold: number;
  unavailableItems: { productId: string; name: string; availableQty: number }[];
  couponDiscount: number;
  couponError: string | null;
  bill: {
    itemTotal: number;
    discount: number;
    couponDiscount: number;
    deliveryFee: number;
    handlingFee: number;
    gstTotal: number;
    tip: number;
    grandTotal: number;
  };
}

export default function CartPage() {
  const router = useRouter();
  const { cart, store, signedIn, isOnline, t, updateQty, removeFromCart } = useCustomer();

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [tip, setTip] = useState(0);
  const [leaveAtDoor, setLeaveAtDoor] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [validated, setValidated] = useState<ValidatedCart | null>(null);
  const [coupons, setCoupons] = useState<{ code: string; minCartValue: number; type: string; value: number }[]>([]);
  const [showLogin, setShowLogin] = useState(false);

  const revalidate = useCallback(async () => {
    if (!store?.id || cart.length === 0) {
      setValidated(null);
      return;
    }
    const res = await apiRequest(`${API_BASE}/customer/cart/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        storeId: store.id,
        items: cart.map((c) => ({ productId: c.productId, qty: c.qty })),
        couponCode: appliedCoupon || undefined,
        tip,
      }),
    });
    if (res.ok) {
      setValidated(await res.json());
    }
  }, [store?.id, cart, appliedCoupon, tip]);

  useEffect(() => {
    revalidate();
  }, [revalidate]);

  useEffect(() => {
    apiRequest(`${API_BASE}/customer/coupons`)
      .then((r) => r.json())
      .then((d) => setCoupons(d.items || []))
      .catch(() => {});
  }, []);

  function handleProceed() {
    if (!isOnline) return;
    if (!signedIn) {
      setShowLogin(true);
      return;
    }
    sessionStorage.setItem(
      'fs_checkout_meta',
      JSON.stringify({ couponCode: appliedCoupon, tip, leaveAtDoor, instructions })
    );
    router.push('/shop/checkout');
  }

  const bill = validated?.bill;
  const mov = validated?.minOrderValue ?? 99;
  const freeThresh = validated?.freeDeliveryThreshold ?? 199;
  const itemTotal = bill?.itemTotal ?? cart.reduce((s, i) => s + i.sellingPrice * i.qty, 0);
  const belowMov = itemTotal < mov;
  const hasUnavailable = (validated?.unavailableItems?.length ?? 0) > 0;

  return (
    <CustomerShell hideCartBar>
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.back()}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-surface border border-border hover:border-primary"
            aria-label="Go back"
          >
            <ArrowLeft className="w-5 h-5 text-text-primary" />
          </button>
          <div>
            <h1 className="font-bold text-text-primary text-lg sm:text-xl">Your Cart</h1>
            <p className="text-xs text-text-secondary">
              {t.deliveryIn} {store?.etaMins ?? 12} {t.minutes}
            </p>
          </div>
        </div>

      {cart.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-border p-10 text-center space-y-4">
          <p className="text-sm font-semibold text-text-primary">Your cart is empty</p>
          <Link
            href="/shop"
            className="inline-flex items-center min-h-[44px] px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold"
          >
            Browse Products
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Free Delivery Bar */}
          <div className="bg-brand-100 border border-brand-200 rounded-xl p-3 text-xs font-medium text-brand-800">
            {itemTotal >= freeThresh
              ? 'Yay! You unlocked FREE delivery on this order.'
              : `Add ${formatINR(freeThresh - itemTotal)} more for FREE delivery`}
          </div>

          {/* Unavailable Items */}
          {hasUnavailable && (
            <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-rose-700">
                <span className="flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" /> Some items just went out of stock
                </span>
                <button
                  onClick={() =>
                    validated?.unavailableItems.forEach((u) => removeFromCart(u.productId))
                  }
                  className="underline"
                >
                  Remove all
                </button>
              </div>
              {validated?.unavailableItems.map((u) => (
                <div key={u.productId} className="text-xs text-rose-700">
                  • {u.name}
                </div>
              ))}
            </div>
          )}

          {/* Items */}
          <div className="bg-white rounded-2xl border border-brand-200 divide-y divide-brand-100">
            {cart.map((item) => (
              <div key={item.productId} className="p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-brand-900 truncate">{item.name}</div>
                  <div className="text-xs text-brand-500">{item.packSize}</div>
                  <div className="text-xs font-bold text-brand-900 mt-1">
                    {formatINR(item.sellingPrice * item.qty)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2 bg-brand-600 text-white rounded-lg px-2 py-1 text-xs font-bold">
                    <button onClick={() => updateQty(item.productId, -1)}>−</button>
                    <span>{item.qty}</span>
                    <button onClick={() => updateQty(item.productId, 1)}>+</button>
                  </div>
                  <button
                    onClick={() => removeFromCart(item.productId)}
                    className="p-1.5 text-brand-400 hover:text-rose-600"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Coupons */}
          <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-bold text-brand-900">
              <Tag className="w-4 h-4 text-brand-600" />
              {t.applyCoupon}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Enter code (e.g. WELCOME50)"
                className="flex-1 min-h-[44px] px-3 py-2 border border-border rounded-xl text-base sm:text-xs font-mono"
              />
              <button
                onClick={() => setAppliedCoupon(couponCode)}
                className="min-h-[44px] px-5 py-2 rounded-xl bg-text-primary text-white text-xs font-semibold"
              >
                Apply
              </button>
            </div>
            {validated?.couponError && (
              <p className="text-xs text-rose-600 font-medium">{validated.couponError}</p>
            )}
            {coupons.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pt-1">
                {coupons.map((c) => (
                  <button
                    key={c.code}
                    onClick={() => {
                      setCouponCode(c.code);
                      setAppliedCoupon(c.code);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-brand-50 border border-brand-200 text-[11px] font-mono text-brand-800 shrink-0"
                  >
                    {c.code} (Min ₹{c.minCartValue})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tip & Instructions */}
          <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-3">
            <div className="text-xs font-bold text-brand-900">Tip your delivery partner</div>
            <div className="flex gap-2">
              {[0, 10, 20, 30].map((amt) => (
                <button
                  key={amt}
                  onClick={() => setTip(amt)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                    tip === amt
                      ? 'bg-brand-600 text-white border-brand-600'
                      : 'border-brand-200 text-brand-700'
                  }`}
                >
                  {amt === 0 ? 'None' : `₹${amt}`}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-brand-800 pt-1">
              <input
                type="checkbox"
                checked={leaveAtDoor}
                onChange={(e) => setLeaveAtDoor(e.target.checked)}
              />
              Leave at door
            </label>
            <input
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Delivery note (optional)"
              className="w-full min-h-[44px] px-3 py-2 border border-border rounded-xl text-base sm:text-xs"
            />
          </div>

          {/* Bill Details */}
          {bill && (
            <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-2 text-xs">
              <div className="font-bold text-sm text-brand-900">{t.billDetails}</div>
              <div className="flex justify-between">
                <span>Item total</span>
                <span>{formatINR(bill.itemTotal)}</span>
              </div>
              {bill.couponDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>Coupon discount</span>
                  <span>-{formatINR(bill.couponDiscount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Delivery fee</span>
                <span>{bill.deliveryFee === 0 ? 'FREE' : formatINR(bill.deliveryFee)}</span>
              </div>
              <div className="flex justify-between">
                <span>Handling fee</span>
                <span>{formatINR(bill.handlingFee)}</span>
              </div>
              {bill.tip > 0 && (
                <div className="flex justify-between">
                  <span>Rider tip</span>
                  <span>{formatINR(bill.tip)}</span>
                </div>
              )}
              <div className="border-t border-brand-100 pt-2 flex justify-between font-bold text-sm text-brand-900">
                <span>{t.grandTotal}</span>
                <span>{formatINR(bill.grandTotal)}</span>
              </div>
            </div>
          )}

          {belowMov && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
              Minimum order value is {formatINR(mov)}. Add {formatINR(mov - itemTotal)} more to
              proceed.
            </div>
          )}

          <button
            disabled={!isOnline || belowMov || hasUnavailable || !validated?.storeOpen}
            onClick={handleProceed}
            className="w-full min-h-[48px] py-3.5 rounded-xl bg-primary hover:bg-primary-dark disabled:opacity-50 text-white font-bold text-sm shadow-md"
          >
            {signedIn
              ? `${t.proceedToPay} · ${formatINR(bill?.grandTotal ?? itemTotal)}`
              : t.loginToOrder}
          </button>
        </div>
      )}
      </div>

      <OtpLoginModal
        open={showLogin}
        onClose={() => setShowLogin(false)}
        onSuccess={() => router.push('/shop/checkout')}
      />
    </CustomerShell>
  );
}
