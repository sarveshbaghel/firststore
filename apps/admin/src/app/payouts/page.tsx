'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { formatINR } from '@firststore/shared';
import { Plus } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { apiFetch } from '@/lib/api';

interface SettlementRow {
  _id: string;
  batchNumber: string;
  franchiseId?: { franchiseCode: string; businessName: string; city: string };
  orderCount: number;
  grossSales: number;
  platformFee: number;
  refunds: number;
  netPayable: number;
  status: string;
  bankReference?: string;
}

export default function PayoutsPage() {
  const [items, setItems] = useState<SettlementRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: SettlementRow[] }>('/settlements');
      setItems(res.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function generateBatch() {
    await apiFetch('/settlements/generate', { method: 'POST' });
    load();
  }

  async function decide(id: string, action: 'approve' | 'release' | 'hold') {
    let reason: string | undefined;
    if (action === 'release' || action === 'hold') {
      const input = window.prompt(`Enter mandatory reason to ${action} settlement:`);
      if (!input || input.trim().length < 3) return;
      reason = input.trim();
    }
    await apiFetch(`/settlements/${id}/decision`, {
      method: 'PATCH',
      body: JSON.stringify({ action, reason }),
    });
    load();
  }

  return (
    <AdminShell
      title="Payouts & Settlements"
      actions={
        <button
          onClick={generateBatch}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Generate Weekly Batch
        </button>
      }
    >
      <div className="bg-white rounded-xl border border-brand-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-brand-500">Loading settlements...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-brand-500">No settlement batches yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-brand-50 text-brand-700 border-b border-brand-200">
                <tr>
                  <th className="sticky left-0 bg-brand-50 z-10 px-4 py-3 font-medium">Batch</th>
                  <th className="px-4 py-3 font-medium">Franchise</th>
                  <th className="px-4 py-3 font-medium">Orders</th>
                  <th className="px-4 py-3 font-medium">Gross Sales</th>
                  <th className="px-4 py-3 font-medium">Platform Fee</th>
                  <th className="px-4 py-3 font-medium">Refunds</th>
                  <th className="px-4 py-3 font-medium">Net Payable</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-100">
                {items.map((s) => (
                  <tr key={s._id} className="hover:bg-brand-50/50">
                    <td className="sticky left-0 bg-white z-10 px-4 py-3 font-mono text-xs font-semibold">{s.batchNumber}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-brand-900">
                        {s.franchiseId?.businessName ?? '—'}
                      </div>
                      <div className="text-xs text-brand-500">{s.franchiseId?.city}</div>
                    </td>
                    <td className="px-4 py-3">{s.orderCount}</td>
                    <td className="px-4 py-3">{formatINR(s.grossSales)}</td>
                    <td className="px-4 py-3 text-rose-700">-{formatINR(s.platformFee)}</td>
                    <td className="px-4 py-3 text-rose-700">-{formatINR(s.refunds)}</td>
                    <td className="px-4 py-3 font-bold text-brand-900">{formatINR(s.netPayable)}</td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-brand-100 text-brand-800 uppercase">
                        {s.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 flex gap-2">
                      {s.status === 'draft' && (
                        <button
                          onClick={() => decide(s._id, 'approve')}
                          className="px-2.5 py-1 rounded bg-brand-600 text-white text-xs"
                        >
                          Approve
                        </button>
                      )}
                      {s.status === 'approved' && (
                        <button
                          onClick={() => decide(s._id, 'release')}
                          className="px-2.5 py-1 rounded bg-brand-900 text-white text-xs"
                        >
                          Release Payout
                        </button>
                      )}
                      {s.status !== 'released' && s.status !== 'on_hold' && (
                        <button
                          onClick={() => decide(s._id, 'hold')}
                          className="px-2.5 py-1 rounded border border-brand-300 text-brand-700 text-xs"
                        >
                          Hold
                        </button>
                      )}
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
