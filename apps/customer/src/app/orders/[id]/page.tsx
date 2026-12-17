'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { io } from 'socket.io-client';
import { formatINR, formatISTDateTime } from '@firststore/shared';
import { ArrowLeft, Phone, Star, AlertTriangle, Printer } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/customer-context';
import { CustomerShell } from '@/components/CustomerShell';

const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:5000';

interface OrderDetail {
  _id: string;
  orderNumber: string;
  status: string;
  deliveryOtp: string;
  bill: { itemTotal: number; deliveryFee: number; handlingFee: number; couponDiscount: number; tip: number; grandTotal: number };
  items: { name: string; packSize: string; qty: number; unitPrice: number }[];
  storeId?: { name: string; address: string };
  riderId?: { name: string; phone: string; rating: number; vehicleNumber?: string };
  timeline: { status: string; at: string }[];
  rating?: { deliveryStars: number };
}

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { token, showToast } = useCustomer();

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [stars, setStars] = useState(5);
  const [issueText, setIssueText] = useState('');
  const [showIssue, setShowIssue] = useState(false);

  const loadOrder = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`${API_BASE}/customer/orders/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const d = await res.json();
      setOrder(d.order);
    }
  }, [id, token]);

  useEffect(() => {
    loadOrder();
    const socket = io(SOCKET_URL);
    socket.emit('join:order', id);
    socket.on('order:status', () => loadOrder());
    return () => {
      socket.disconnect();
    };
  }, [id, loadOrder]);

  async function handleCancel() {
    const res = await fetch(`${API_BASE}/customer/orders/${id}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ reason: 'Changed my mind' }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.message || 'Cannot cancel order');
    } else {
      showToast('Order cancelled');
      loadOrder();
    }
  }

  async function handleRate() {
    const res = await fetch(`${API_BASE}/customer/orders/${id}/rate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ deliveryStars: stars, itemStars: stars }),
    });
    if (res.ok) {
      showToast('Thank you for your rating!');
      loadOrder();
    }
  }

  async function handleIssue(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API_BASE}/customer/orders/${id}/issue`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ category: 'missing_item', description: issueText }),
    });
    if (res.ok) {
      showToast('Issue & refund request submitted');
      setShowIssue(false);
    }
  }

  const canCancel = order && ['placed', 'accepted_by_store', 'packing'].includes(order.status);

  return (
    <CustomerShell hideCartBar>
      <header className="bg-white border-b border-brand-200 p-4 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="p-1.5 rounded-full hover:bg-brand-100">
            <ArrowLeft className="w-5 h-5 text-brand-900" />
          </button>
          <h1 className="font-bold text-brand-900 text-base">
            {order?.orderNumber || 'Order Tracking'}
          </h1>
        </div>
        <button
          onClick={() => window.print()}
          className="p-2 rounded-lg border border-brand-200 text-brand-700"
          aria-label="Print invoice"
        >
          <Printer className="w-4 h-4" />
        </button>
      </header>

      {!order ? (
        <div className="p-8 text-center text-sm text-brand-500">Loading order details...</div>
      ) : (
        <div className="p-4 space-y-4">
          <div className="bg-brand-900 text-white rounded-2xl p-4">
            <div className="text-xs uppercase tracking-wider text-brand-300">Live Status</div>
            <div className="text-lg font-bold mt-1 uppercase">
              {order.status.replace(/_/g, ' ')}
            </div>
            <div className="text-xs text-brand-200 mt-1">
              Delivery OTP: <strong className="font-mono text-white">{order.deliveryOtp}</strong>
            </div>
          </div>

          {order.riderId && (
            <div className="bg-white rounded-2xl border border-brand-200 p-4 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-brand-900">{order.riderId.name}</div>
                <div className="text-xs text-brand-500">
                  {order.riderId.rating}★ · {order.riderId.vehicleNumber}
                </div>
              </div>
              {order.status !== 'delivered' && (
                <a
                  href={`tel:${order.riderId.phone}`}
                  className="p-2.5 rounded-full bg-brand-600 text-white"
                  aria-label="Call rider"
                >
                  <Phone className="w-4 h-4" />
                </a>
              )}
            </div>
          )}

          {/* Timeline */}
          <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-2">
            <div className="text-xs font-bold text-brand-900">Timeline</div>
            {order.timeline.map((t, idx) => (
              <div key={idx} className="flex justify-between text-xs">
                <span className="font-medium capitalize text-brand-800">
                  {t.status.replace(/_/g, ' ')}
                </span>
                <span className="text-brand-500">{formatISTDateTime(t.at)}</span>
              </div>
            ))}
          </div>

          {/* Items & Bill */}
          <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-2 text-xs">
            <div className="font-bold text-sm text-brand-900">Items & Bill</div>
            {order.items.map((item, idx) => (
              <div key={idx} className="flex justify-between">
                <span>
                  {item.qty} × {item.name} ({item.packSize})
                </span>
                <span className="font-semibold">{formatINR(item.unitPrice * item.qty)}</span>
              </div>
            ))}
            <div className="border-t border-brand-100 pt-2 flex justify-between font-bold text-sm text-brand-900">
              <span>Grand Total</span>
              <span>{formatINR(order.bill.grandTotal)}</span>
            </div>
          </div>

          {/* Rating */}
          {order.status === 'delivered' && !order.rating && (
            <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-3">
              <div className="text-sm font-bold text-brand-900">Rate your delivery</div>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button key={s} onClick={() => setStars(s)}>
                    <Star
                      className={`w-6 h-6 ${
                        s <= stars ? 'fill-brand-600 text-brand-600' : 'text-brand-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <button
                onClick={handleRate}
                className="w-full py-2 rounded-xl bg-brand-600 text-white text-xs font-semibold"
              >
                Submit Rating
              </button>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-2">
            {canCancel ? (
              <button
                onClick={handleCancel}
                className="flex-1 py-3 rounded-xl border border-rose-300 text-rose-700 text-xs font-semibold bg-white"
              >
                Cancel Order
              </button>
            ) : (
              <div className="flex-1 py-3 px-3 rounded-xl bg-brand-100 text-brand-600 text-[11px] text-center">
                Cancellation disabled after packing
              </div>
            )}
            <button
              onClick={() => setShowIssue(true)}
              className="flex-1 py-3 rounded-xl bg-brand-900 text-white text-xs font-semibold flex items-center justify-center gap-1"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Report Issue
            </button>
          </div>
        </div>
      )}

      {showIssue && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center">
          <form onSubmit={handleIssue} className="bg-white w-full max-w-md rounded-t-3xl p-5 space-y-3">
            <h3 className="font-bold text-brand-900">Report an Issue</h3>
            <textarea
              required
              placeholder="Describe the missing or damaged item..."
              value={issueText}
              onChange={(e) => setIssueText(e.target.value)}
              className="w-full p-3 border border-brand-200 rounded-xl text-xs"
              rows={3}
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowIssue(false)}
                className="flex-1 py-2.5 border rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-brand-600 text-white rounded-xl text-xs font-semibold"
              >
                Submit
              </button>
            </div>
          </form>
        </div>
      )}
    </CustomerShell>
  );
}
