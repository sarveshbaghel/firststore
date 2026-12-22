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

  const [order, setOrder] = useState<OrderDetail & { paymentStatus?: string; paymentMode?: string } | null>(null);
  const [riderLoc, setRiderLoc] = useState<{ lat: number; lng: number; ts: number } | null>(null);
  const [stars, setStars] = useState(5);
  const [issueText, setIssueText] = useState('');
  const [issuePhoto, setIssuePhoto] = useState('');
  const [showIssue, setShowIssue] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ sender: string; text: string; at: string }[]>([]);
  const [chatText, setChatText] = useState('');

  const loadOrder = useCallback(async () => {
    if (!token) return;
    const [res, chatRes] = await Promise.all([
      fetch(`${API_BASE}/customer/orders/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
      fetch(`${API_BASE}/customer/orders/${id}/chat`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);
    if (res.ok) {
      const d = await res.json();
      setOrder(d.order);
    }
    if (chatRes.ok) {
      const c = await chatRes.json();
      setChatMessages(c.messages || []);
    }
  }, [id, token]);

  useEffect(() => {
    loadOrder();
    const socket = io(SOCKET_URL, { auth: { token } });
    socket.emit('join:order', id);
    socket.on('order:status', () => loadOrder());
    socket.on('order:updated', () => loadOrder());
    socket.on('order:chat', (msg: { sender: string; text: string; at: string }) => {
      setChatMessages((prev) => [...prev, msg]);
    });
    socket.on('rider:location', (loc: { lat: number; lng: number; ts: number }) => {
      setRiderLoc(loc);
    });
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
      body: JSON.stringify({
        category: 'missing_item',
        description: issueText,
        photo: issuePhoto || undefined,
      }),
    });
    if (res.ok) {
      showToast('Issue & refund request submitted');
      setShowIssue(false);
      setIssuePhoto('');
      loadOrder();
    }
  }

  async function handleSendChat(e: React.FormEvent) {
    e.preventDefault();
    if (!chatText.trim()) return;
    const res = await fetch(`${API_BASE}/customer/orders/${id}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ text: chatText.trim() }),
    });
    if (res.ok) {
      setChatText('');
    }
  }

  const canCancel = order && ['placed', 'accepted_by_store', 'packing'].includes(order.status);

  return (
    <CustomerShell hideCartBar>
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => router.back()}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-surface border border-border hover:border-primary"
              aria-label="Go back"
            >
              <ArrowLeft className="w-5 h-5 text-text-primary" />
            </button>
            <h1 className="font-bold text-text-primary text-lg sm:text-xl">
              {order?.orderNumber || 'Order Tracking'}
            </h1>
          </div>
          <button
            onClick={() => window.print()}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-surface border border-border text-text-primary hover:border-primary"
            aria-label="Print invoice"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>

      {!order ? (
        <div className="p-8 text-center text-sm text-text-secondary">Loading order details...</div>
      ) : (
        <div className="space-y-4">
          <div className="bg-primary-dark text-white rounded-2xl p-5">
            <div className="text-xs uppercase tracking-wider text-emerald-200">Live Status</div>
            <div className="text-lg font-bold mt-1 uppercase">
              {order.status.replace(/_/g, ' ')}
            </div>
            <div className="text-xs text-emerald-100 mt-1">
              Delivery OTP: <strong className="font-mono text-white">{order.deliveryOtp}</strong>
            </div>
          </div>

          {order.status === 'delivery_failed' && (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 text-sm text-red-800 font-medium">
              Delivery could not be completed. Our support team will contact you shortly for redelivery or refund.
            </div>
          )}

          {order.riderId && (
            <div className="bg-surface rounded-2xl border border-border p-4 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-text-primary">{order.riderId.name}</div>
                <div className="text-xs text-text-secondary">
                  {order.riderId.rating}★ · {order.riderId.vehicleNumber}
                </div>
                {riderLoc && order.status !== 'delivered' && (
                  <div className="text-[11px] font-medium text-primary mt-1">
                    Live GPS: {riderLoc.lat.toFixed(4)}, {riderLoc.lng.toFixed(4)}
                  </div>
                )}
              </div>
              {order.status !== 'delivered' && (
                <a
                  href={`tel:${order.riderId.phone}`}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-primary text-white"
                  aria-label="Call rider"
                >
                  <Phone className="w-4 h-4" />
                </a>
              )}
            </div>
          )}

          {/* Timeline */}
          <div className="bg-surface rounded-2xl border border-border p-4 space-y-2">
            <div className="text-xs font-bold text-text-primary">Timeline</div>
            {order.timeline.map((t, idx) => (
              <div key={idx} className="flex justify-between gap-2 text-xs">
                <span className="font-medium capitalize text-text-primary">
                  {t.status.replace(/_/g, ' ')}
                </span>
                <span className="text-text-secondary">{formatISTDateTime(t.at)}</span>
              </div>
            ))}
          </div>

          {/* Items & Bill */}
          <div className="bg-surface rounded-2xl border border-border p-4 space-y-2 text-xs">
            <div className="font-bold text-sm text-text-primary">Items & Bill</div>
            {order.items.map((item, idx) => (
              <div key={idx} className="flex justify-between gap-2">
                <span>
                  {item.qty} × {item.name} ({item.packSize})
                </span>
                <span className="font-semibold shrink-0">{formatINR(item.unitPrice * item.qty)}</span>
              </div>
            ))}
            <div className="border-t border-border pt-2 flex justify-between font-bold text-sm text-text-primary">
              <span>Grand Total</span>
              <span>{formatINR(order.bill.grandTotal)}</span>
            </div>
          </div>

          {/* Rating */}
          {order.status === 'delivered' && !order.rating && (
            <div className="bg-surface rounded-2xl border border-border p-4 space-y-3">
              <div className="text-sm font-bold text-text-primary">Rate your delivery</div>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((s) => (
                  <button
                    key={s}
                    onClick={() => setStars(s)}
                    className="min-w-[44px] min-h-[44px] flex items-center justify-center"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        s <= stars ? 'fill-accent text-accent' : 'text-border'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <button
                onClick={handleRate}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-primary text-white text-xs font-semibold"
              >
                Submit Rating
              </button>
            </div>
          )}

          {/* Support Chat */}
          <div className="bg-surface rounded-2xl border border-border p-4 space-y-3">
            <div className="text-xs font-bold text-text-primary">Order Support Chat</div>
            <div className="max-h-40 overflow-y-auto space-y-2 text-xs">
              {chatMessages.length === 0 ? (
                <p className="text-text-secondary">Need help? Send a message to support.</p>
              ) : (
                chatMessages.map((m, idx) => (
                  <div key={idx} className="rounded-lg bg-background p-2">
                    <span className="font-bold">{m.sender}: </span>
                    <span>{m.text}</span>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-xs"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-primary text-white text-xs font-semibold"
              >
                Send
              </button>
            </form>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-2">
            {canCancel ? (
              <button
                onClick={handleCancel}
                className="flex-1 min-h-[44px] py-3 rounded-xl border border-rose-300 text-rose-700 text-xs font-semibold bg-surface"
              >
                Cancel Order
              </button>
            ) : (
              <div className="flex-1 min-h-[44px] flex items-center justify-center py-3 px-3 rounded-xl bg-background border border-border text-text-secondary text-xs text-center">
                Cancellation disabled after packing
              </div>
            )}
            <button
              onClick={() => setShowIssue(true)}
              className="flex-1 min-h-[44px] py-3 rounded-xl bg-text-primary text-white text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              Report Issue
            </button>
          </div>
        </div>
      )}
      </div>

      {showIssue && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form onSubmit={handleIssue} className="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 space-y-3">
            <h3 className="font-bold text-text-primary">Report an Issue</h3>
            <textarea
              required
              placeholder="Describe the missing or damaged item..."
              value={issueText}
              onChange={(e) => setIssueText(e.target.value)}
              className="w-full p-3 border border-border rounded-xl text-base sm:text-xs"
              rows={3}
            />
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => setIssuePhoto(String(reader.result || ''));
                reader.readAsDataURL(file);
              }}
              className="w-full text-xs"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowIssue(false)}
                className="flex-1 min-h-[44px] py-2.5 border border-border rounded-xl text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 min-h-[44px] py-2.5 bg-primary text-white rounded-xl text-xs font-semibold"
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
