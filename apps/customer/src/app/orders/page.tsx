'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatINR, formatISTDateTime } from '@firststore/shared';
import { API_BASE, useCustomer } from '@/lib/customer-context';
import { CustomerShell } from '@/components/CustomerShell';
import { OtpLoginModal } from '@/components/OtpLoginModal';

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
  const { token, t, addToCart, showToast } = useCustomer();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLogin, setShowLogin] = useState(false);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    fetch(`${API_BASE}/customer/orders`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((d) => setOrders(d.items || []))
      .finally(() => setLoading(false));
  }, [token]);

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
    router.push('/cart');
  }

  return (
    <CustomerShell>
      <header className="bg-white border-b border-brand-200 p-4 sticky top-0 z-20">
        <h1 className="font-bold text-brand-900 text-base">{t.orders}</h1>
      </header>

      <div className="p-4 space-y-3">
        {!token ? (
          <div className="bg-white rounded-2xl border border-brand-200 p-6 text-center space-y-3">
            <p className="text-sm text-brand-700">Log in to view your orders and live tracking.</p>
            <button
              onClick={() => setShowLogin(true)}
              className="px-5 py-2.5 rounded-xl bg-brand-600 text-white text-sm font-semibold"
            >
              Login with Phone OTP
            </button>
          </div>
        ) : loading ? (
          <div className="text-sm text-brand-500 text-center py-8">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="text-sm text-brand-500 text-center py-8">No orders placed yet.</div>
        ) : (
          orders.map((o) => (
            <div key={o._id} className="bg-white rounded-2xl border border-brand-200 p-4 space-y-2.5">
              <Link href={`/orders/${o._id}`} className="block">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-brand-900">{o.orderNumber}</span>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-brand-100 text-brand-800">
                    {o.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <div className="text-xs text-brand-500 mt-1">{formatISTDateTime(o.createdAt)}</div>
                <div className="text-sm font-bold text-brand-900 mt-1">
                  {formatINR(o.bill.grandTotal)} · {o.items.length} items
                </div>
              </Link>
              <div className="flex gap-2 pt-1">
                <Link
                  href={`/orders/${o._id}`}
                  className="flex-1 text-center py-2 rounded-xl border border-brand-200 text-xs font-semibold text-brand-800"
                >
                  Track / Details
                </Link>
                <button
                  onClick={() => handleReorder(o)}
                  className="flex-1 py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold"
                >
                  {t.reorder}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <OtpLoginModal open={showLogin} onClose={() => setShowLogin(false)} />
    </CustomerShell>
  );
}
