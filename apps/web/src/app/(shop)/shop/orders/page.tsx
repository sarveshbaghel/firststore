'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatINR, formatISTDateTime } from '@firststore/shared';
import { API_BASE, useCustomer } from '@/lib/shop/customer-context';
import { CustomerShell } from '@/components/shop/CustomerShell';
import { OtpLoginModal } from '@/components/shop/OtpLoginModal';

interface OrderSummary {
  _id: string;
  orderNumber: string;
  status: string;
  bill: { grandTotal: number };
  items: { productId: string; name: string; packSize: string; unitPrice: number; mrp: number; qty: number }[];
  createdAt: string;
}

export default function OrdersHistoryPage() {
  const router = useRouter();
  const { signedIn, t, addToCart, showToast } = useCustomer();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLogin, setShowLogin] = useState(false);

  useEffect(() => {
    if (!signedIn) {
      setLoading(false);
      return;
    }
    apiRequest(`${API_BASE}/customer/orders`, {
      headers: { },
    })
      .then((r) => r.json())
      .then((d) => setOrders(d.items || []))
      .finally(() => setLoading(false));
  }, [signedIn]);

  function handleReorder(o: OrderSummary) {
    o.items.forEach((item) => {
      addToCart({
        productId: item.productId,
        name: item.name,
        packSize: item.packSize,
        sellingPrice: item.unitPrice,
        mrp: item.mrp,
      });
    });
    showToast('Available items added to cart');
    router.push('/shop/cart');
  }

  return (
    <CustomerShell>
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className="font-bold text-text-primary text-xl">{t.orders}</h1>

        {!signedIn ? (
          <div className="bg-surface rounded-2xl border border-border p-8 text-center space-y-3">
            <p className="text-sm text-text-secondary">Log in to view your orders and live tracking.</p>
            <button
              onClick={() => setShowLogin(true)}
              className="min-h-[44px] px-6 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold"
            >
              Login with Phone OTP
            </button>
          </div>
        ) : loading ? (
          <div className="text-sm text-text-secondary text-center py-8">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="bg-surface rounded-2xl border border-border p-8 text-sm text-text-secondary text-center">
            No orders placed yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {orders.map((o) => (
              <div key={o._id} className="bg-surface rounded-2xl border border-border p-4 space-y-3 flex flex-col justify-between">
                <Link href={`/shop/orders/${o._id}`} className="block">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-text-primary">{o.orderNumber}</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-brand-50 text-primary">
                      {o.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-xs text-text-secondary mt-1">{formatISTDateTime(o.createdAt)}</div>
                  <div className="text-sm font-bold text-text-primary mt-1.5">
                    {formatINR(o.bill.grandTotal)} · {o.items.length} items
                  </div>
                </Link>
                <div className="flex gap-2 pt-1">
                  <Link
                    href={`/shop/orders/${o._id}`}
                    className="flex-1 min-h-[44px] flex items-center justify-center rounded-xl border border-border text-xs font-semibold text-text-primary hover:border-primary"
                  >
                    Track / Details
                  </Link>
                  <button
                    onClick={() => handleReorder(o)}
                    className="flex-1 min-h-[44px] rounded-xl bg-primary text-white text-xs font-semibold"
                  >
                    {t.reorder}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <OtpLoginModal open={showLogin} onClose={() => setShowLogin(false)} />
    </CustomerShell>
  );
}
