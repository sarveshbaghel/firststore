'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { formatINR, formatISTDateTime } from '@firststore/shared';
import { RefreshCw } from 'lucide-react';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiFetch } from '@/lib/admin/api';

interface OrderItemRow {
  _id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  storeId?: { name: string; code: string; city: string };
  items: { name: string; qty: number }[];
  bill: { grandTotal: number };
  paymentMode: string;
  paymentStatus: string;
  status: string;
  createdAt: string;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderItemRow[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiFetch<{ items: OrderItemRow[] }>(`/orders?${params.toString()}`);
      setOrders(res.items);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadOrders();
    if (!autoRefresh) return;
    const id = setInterval(loadOrders, 15000);
    return () => clearInterval(id);
  }, [loadOrders, autoRefresh]);

  return (
    <AdminShell
      title="Orders"
      actions={
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="rounded border-slate-300"
            />
            Auto-refresh (15s)
          </label>
          <button
            onClick={loadOrders}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </button>
        </div>
      }
    >
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex gap-2 flex-wrap">
          {[
            { label: 'All', value: '' },
            { label: 'Placed', value: 'placed' },
            { label: 'Packing', value: 'packing' },
            { label: 'Packed', value: 'packed' },
            { label: 'Out for delivery', value: 'out_for_delivery' },
            { label: 'Delivered', value: 'delivered' },
          ].map((tab) => (
            <button
              key={tab.value}
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium ${
                statusFilter === tab.value
                  ? 'bg-espresso-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading orders...</div>
        ) : orders.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No orders match this filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-espresso-50 text-espresso-700 border-b border-espresso-200">
                <tr>
                  <th className="sticky left-0 bg-espresso-50 z-10 px-4 py-3 font-medium">Order ID</th>
                  <th className="px-4 py-3 font-medium">Customer</th>
                  <th className="px-4 py-3 font-medium">Store</th>
                  <th className="px-4 py-3 font-medium">Items</th>
                  <th className="px-4 py-3 font-medium">Amount</th>
                  <th className="px-4 py-3 font-medium">Payment</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso-100">
                {orders.map((o) => (
                  <tr key={o._id} className="hover:bg-espresso-50/50">
                    <td className="sticky left-0 bg-white z-10 px-4 py-3 font-mono text-xs font-semibold text-espresso-900">
                      {o.orderNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{o.customerName}</div>
                      <div className="text-xs text-slate-500">{o.customerPhone}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {o.storeId ? `${o.storeId.name} (${o.storeId.city})` : '—'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{o.items.length} items</td>
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {formatINR(o.bill.grandTotal)}
                    </td>
                    <td className="px-4 py-3 uppercase text-xs text-slate-600">
                      {o.paymentMode} · {o.paymentStatus}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-espresso-50 text-espresso-700 uppercase">
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatISTDateTime(o.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
