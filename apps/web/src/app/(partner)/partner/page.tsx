'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  KeyRound,
  PackageCheck,
  RefreshCw,
  ShoppingBag,
  XCircle,
} from 'lucide-react';
import { partnerFetch } from '@/lib/partner/api';
import { usePartner } from '@/lib/partner/partner-context';

type OrderTab = 'new' | 'packing' | 'ready' | 'handed_over' | 'completed' | 'cancelled';

const TABS: { id: OrderTab; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'packing', label: 'Packing' },
  { id: 'ready', label: 'Ready' },
  { id: 'handed_over', label: 'Handed Over' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

function PackingTimer({ since }: { since?: string }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const start = since ? new Date(since).getTime() : Date.now();
    const update = () => setSecs(Math.max(0, Math.floor((Date.now() - start) / 1000)));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [since]);

  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  const color =
    mins < 3
      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
      : mins < 5
      ? 'bg-amber-100 text-amber-800 border-amber-200'
      : 'bg-red-100 text-red-800 border-red-200';

  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-bold ${color}`}>
      <Clock className="h-3.5 w-3.5" />
      {String(mins).padStart(2, '0')}:{String(rem).padStart(2, '0')}
    </span>
  );
}

export default function PartnerOrdersPage() {
  const {
    activeStoreId,
    summary,
    staff,
    orderRefreshTick,
    mutateWithOfflineQueue,
    refreshSummary,
  } = usePartner();

  const [tab, setTab] = useState<OrderTab>('new');
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectOrderId, setRejectOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<'out_of_stock' | 'too_busy' | 'closing'>('out_of_stock');
  const [handoverCodes, setHandoverCodes] = useState<Record<string, string>>({});

  const loadOrders = useCallback(async () => {
    if (!activeStoreId) return;
    setLoading(true);
    setError('');
    try {
      const res = await partnerFetch<{ items: any[] }>(
        `/v1/partner/stores/${activeStoreId}/orders?tab=${tab}`
      );
      setOrders(res.items || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load orders');
    } finally {
      setLoading(false);
    }
  }, [activeStoreId, tab]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders, orderRefreshTick]);

  const handleAccept = async (orderId: string, orderNumber: string) => {
    setBusyId(orderId);
    setActionMsg('');
    try {
      await mutateWithOfflineQueue(`/v1/partner/orders/${orderId}/accept`, 'POST', {}, `Accept ${orderNumber}`);
      setActionMsg(`Order ${orderNumber} accepted and moved to Packing.`);
      await loadOrders();
      await refreshSummary();
    } catch (err: any) {
      setError(err?.message || 'Failed to accept order');
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (orderId: string, orderNumber: string) => {
    setBusyId(orderId);
    setActionMsg('');
    try {
      await mutateWithOfflineQueue(
        `/v1/partner/orders/${orderId}/reject`,
        'POST',
        { reason: rejectReason },
        `Reject ${orderNumber}`
      );
      setRejectOrderId(null);
      setActionMsg(`Order ${orderNumber} rejected.`);
      await loadOrders();
      await refreshSummary();
    } catch (err: any) {
      setError(err?.message || 'Failed to reject order');
    } finally {
      setBusyId(null);
    }
  };

  const handleItemStatus = async (
    orderId: string,
    itemIndex: number,
    status: 'pending' | 'picked' | 'removed'
  ) => {
    setBusyId(`${orderId}-${itemIndex}`);
    try {
      const res = await mutateWithOfflineQueue(
        `/v1/partner/orders/${orderId}/items/${itemIndex}`,
        'PATCH',
        { status },
        `Item ${itemIndex} -> ${status}`
      );
      if (res?.order) {
        setOrders((prev) => prev.map((o) => ((o._id || o.id) === orderId ? res.order : o)));
      } else {
        await loadOrders();
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to update item');
    } finally {
      setBusyId(null);
    }
  };

  const handlePack = async (orderId: string, orderNumber: string) => {
    setBusyId(orderId);
    setActionMsg('');
    try {
      await mutateWithOfflineQueue(`/v1/partner/orders/${orderId}/pack`, 'POST', {}, `Pack ${orderNumber}`);
      setActionMsg(`Order ${orderNumber} marked Ready for Rider Pickup.`);
      await loadOrders();
      await refreshSummary();
    } catch (err: any) {
      setError(err?.message || 'Failed to mark packed');
    } finally {
      setBusyId(null);
    }
  };

  const handleHandover = async (orderId: string, orderNumber: string) => {
    const code = (handoverCodes[orderId] || '').trim();
    if (code.length !== 4) {
      setError('Enter the 4-digit rider handover code');
      return;
    }
    setBusyId(orderId);
    setError('');
    setActionMsg('');
    try {
      await partnerFetch(`/v1/partner/orders/${orderId}/handover`, {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      setActionMsg(`Order ${orderNumber} handed over to rider.`);
      await loadOrders();
      await refreshSummary();
    } catch (err: any) {
      setError(err?.message || 'Invalid handover code');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Today's Store Summary Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'New Orders', value: summary?.newOrders ?? 0, dot: 'bg-accent' },
          { label: 'In Packing', value: summary?.inPacking ?? 0, dot: 'bg-[#1F7A4D]' },
          { label: 'Ready Pickup', value: summary?.readyForPickup ?? 0, dot: 'bg-blue-600' },
          { label: 'Delivered', value: summary?.delivered ?? 0, dot: 'bg-emerald-600' },
          { label: 'Cancelled', value: summary?.cancelled ?? 0, dot: 'bg-red-500' },
          {
            label: staff?.role === 'picker' ? 'Low Stock SKUs' : "Today's Earnings",
            value:
              staff?.role === 'picker'
                ? summary?.lowStockCount ?? 0
                : `₹${Math.round(summary?.todayEarnings ?? 0)}`,
            dot: 'bg-[#165B39]',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-2xl border border-[#E5EFE7] p-4 shadow-sm"
          >
            <div className="flex items-center gap-2">
              <span className={`h-2 w-2 rounded-full ${card.dot}`} />
              <p className="text-xs font-medium text-[#6B7280]">{card.label}</p>
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-[#132A1C] mt-1.5">
              {card.value}
            </p>
          </div>
        ))}
      </section>

      {/* Order Tabs + Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap transition ${
                tab === t.id
                  ? 'bg-[#1F7A4D] text-white shadow-sm'
                  : 'bg-white border border-[#E5EFE7] text-[#4B5563] hover:text-[#132A1C]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            loadOrders();
            refreshSummary();
          }}
          className="min-h-[44px] px-4 rounded-xl bg-surface border border-border text-sm font-semibold flex items-center justify-center gap-2 hover:bg-background self-start sm:self-auto"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Refresh</span>
        </button>
      </div>

      {actionMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-medium text-emerald-800">
          {actionMsg}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Orders List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-48 rounded-2xl bg-surface border border-border animate-pulse" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-surface rounded-2xl border border-border p-10 text-center space-y-2">
          <ShoppingBag className="h-10 w-10 text-text-secondary mx-auto opacity-60" />
          <p className="text-base font-bold text-text-primary">No orders in {tab.replace('_', ' ')}</p>
          <p className="text-sm text-text-secondary">
            New customer orders for this store will appear here in real time.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {orders.map((order) => {
            const oid = order._id || order.id;
            const items = order.items || [];
            const hasPendingItems = items.some((it: any) => !it.status || it.status === 'pending');

            return (
              <article
                key={oid}
                className="bg-surface rounded-2xl border border-border p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-text-primary">{order.orderNumber}</h3>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-background border border-border uppercase">
                          {order.status}
                        </span>
                      </div>
                      <p className="text-xs text-text-secondary mt-0.5">
                        {order.customerName} • {order.paymentMethod?.toUpperCase()} • ₹{order.total}
                      </p>
                    </div>

                    {order.status === 'packing' && <PackingTimer since={order.acceptedAt || order.updatedAt} />}
                  </div>

                  {/* Picklist */}
                  <div className="divide-y divide-border rounded-xl border border-border bg-background/50">
                    {items.map((item: any, idx: number) => {
                      const st = item.status || 'pending';
                      const isPacking = order.status === 'packing';
                      return (
                        <div
                          key={`${oid}-${idx}`}
                          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p
                              className={`text-sm font-semibold ${
                                st === 'removed' ? 'line-through text-red-600' : 'text-text-primary'
                              }`}
                            >
                              {item.name} × {item.quantity}
                            </p>
                            <p className="text-xs text-text-secondary">
                              {item.packSize} • SKU: {item.sku} • ₹{item.lineTotal}
                            </p>
                          </div>

                          {isPacking ? (
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                disabled={busyId === `${oid}-${idx}`}
                                onClick={() =>
                                  handleItemStatus(oid, idx, st === 'picked' ? 'pending' : 'picked')
                                }
                                className={`min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                                  st === 'picked'
                                    ? 'bg-primary text-white border-primary'
                                    : 'bg-surface border-border text-text-primary hover:bg-emerald-50'
                                }`}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                <span>{st === 'picked' ? 'Picked' : 'Pick'}</span>
                              </button>

                              <button
                                type="button"
                                disabled={busyId === `${oid}-${idx}`}
                                onClick={() =>
                                  handleItemStatus(oid, idx, st === 'removed' ? 'pending' : 'removed')
                                }
                                className={`min-h-[44px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                                  st === 'removed'
                                    ? 'bg-red-600 text-white border-red-600'
                                    : 'bg-surface border-red-200 text-red-700 hover:bg-red-50'
                                }`}
                              >
                                <XCircle className="h-4 w-4" />
                                <span>{st === 'removed' ? 'Unavailable' : 'No Stock'}</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs font-bold capitalize text-text-secondary">
                              {st}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Order Actions */}
                {tab === 'new' && (
                  <div className="pt-2 border-t border-border">
                    {rejectOrderId === oid ? (
                      <div className="space-y-2.5">
                        <select
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value as any)}
                          className="w-full min-h-[44px] rounded-xl border border-border px-3 text-base sm:text-sm bg-surface"
                        >
                          <option value="out_of_stock">Items out of stock</option>
                          <option value="too_busy">Store too busy</option>
                          <option value="closing">Store closing soon</option>
                        </select>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setRejectOrderId(null)}
                            className="flex-1 min-h-[44px] rounded-xl border border-border text-sm font-semibold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={busyId === oid}
                            onClick={() => handleReject(oid, order.orderNumber)}
                            className="flex-1 min-h-[44px] rounded-xl bg-red-600 text-white text-sm font-bold"
                          >
                            Confirm Reject
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex gap-2.5">
                        <button
                          type="button"
                          onClick={() => setRejectOrderId(oid)}
                          className="flex-1 min-h-[44px] rounded-xl border border-red-300 text-red-700 text-sm font-semibold hover:bg-red-50"
                        >
                          Reject
                        </button>
                        <button
                          type="button"
                          disabled={busyId === oid}
                          onClick={() => handleAccept(oid, order.orderNumber)}
                          className="flex-[2] min-h-[44px] rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold"
                        >
                          {busyId === oid ? 'Accepting...' : 'Accept Order'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {tab === 'packing' && (
                  <div className="pt-2 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    {hasPendingItems ? (
                      <p className="text-xs text-amber-700 flex items-center gap-1.5 font-medium">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        Tick or mark every item before packing.
                      </p>
                    ) : (
                      <p className="text-xs text-emerald-700 font-semibold">All items accounted for.</p>
                    )}
                    <button
                      type="button"
                      disabled={hasPendingItems || busyId === oid}
                      onClick={() => handlePack(oid, order.orderNumber)}
                      className="min-h-[44px] px-5 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      <PackageCheck className="h-4 w-4" />
                      <span>Mark Packed</span>
                    </button>
                  </div>
                )}

                {tab === 'ready' && (
                  <div className="pt-2 border-t border-border space-y-2">
                    <div className="flex items-center justify-between text-xs text-text-secondary">
                      <span>Rider: {order.riderName || 'Assigning rider...'}</span>
                      {order.handoverCode && (
                        <span className="font-mono font-bold text-text-primary">
                          Code: {order.handoverCode}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <KeyRound className="h-4 w-4 text-text-secondary absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          placeholder="4-digit rider code"
                          value={handoverCodes[oid] || ''}
                          onChange={(e) =>
                            setHandoverCodes((prev) => ({
                              ...prev,
                              [oid]: e.target.value.replace(/\D/g, ''),
                            }))
                          }
                          className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-border bg-surface text-base sm:text-sm font-mono"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busyId === oid}
                        onClick={() => handleHandover(oid, order.orderNumber)}
                        className="min-h-[44px] px-5 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold"
                      >
                        Verify & Hand Over
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
