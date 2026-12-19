'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { formatINR } from '@firststore/shared';
import { AdminShell } from '@/components/AdminShell';
import { apiFetch } from '@/lib/api';

interface RiderRow {
  _id: string;
  riderCode: string;
  name: string;
  phone: string;
  city: string;
  vehicleType: string;
  vehicleNumber?: string;
  status: string;
  availability: string;
  rating: number;
  deliveriesCount: number;
  cashHeld: number;
  strikes: number;
  assignedStoreId?: { name: string; code: string };
}

export default function RidersPage() {
  const [riders, setRiders] = useState<RiderRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadRiders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: RiderRow[] }>('/riders');
      setRiders(res.items);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRiders();
  }, [loadRiders]);

  async function handleAction(id: string, action: string) {
    let reason: string | undefined;
    if (action === 'block' || action === 'unblock') {
      const input = window.prompt(`Enter mandatory reason to ${action} rider:`);
      if (!input || input.trim().length < 3) return;
      reason = input.trim();
    }
    await apiFetch(`/riders/${id}/action`, {
      method: 'PATCH',
      body: JSON.stringify({ action, reason }),
    });
    loadRiders();
  }

  return (
    <AdminShell title="Riders & Cash Reconciliation">
      <div className="bg-white rounded-xl border border-brand-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-brand-500">Loading riders...</div>
        ) : riders.length === 0 ? (
          <div className="p-8 text-center text-sm text-brand-500">No riders found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-brand-50 text-brand-700 border-b border-brand-200">
                <tr>
                  <th className="sticky left-0 bg-brand-50 z-10 px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Rider</th>
                  <th className="px-4 py-3 font-medium">City / Store</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Deliveries</th>
                  <th className="px-4 py-3 font-medium">COD Held</th>
                  <th className="px-4 py-3 font-medium">Strikes</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-100">
                {riders.map((r) => (
                  <tr key={r._id} className="hover:bg-brand-50/50">
                    <td className="sticky left-0 bg-white z-10 px-4 py-3 font-mono text-xs font-semibold">{r.riderCode}</td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-brand-900">{r.name}</div>
                      <div className="text-xs text-brand-500">{r.phone} · {r.vehicleType.toUpperCase()}</div>
                    </td>
                    <td className="px-4 py-3 text-brand-700">
                      {r.city} {r.assignedStoreId ? `(${r.assignedStoreId.code})` : ''}
                    </td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-brand-100 text-brand-800 uppercase">
                        {r.status} · {r.availability}
                      </span>
                    </td>
                    <td className="px-4 py-3">{r.deliveriesCount} ({r.rating.toFixed(1)}★)</td>
                    <td className="px-4 py-3 font-semibold">{formatINR(r.cashHeld)}</td>
                    <td className="px-4 py-3">{r.strikes}/3</td>
                    <td className="px-4 py-3 flex gap-2">
                      {r.status === 'applied' && (
                        <button
                          onClick={() => handleAction(r._id, 'approve')}
                          className="px-2.5 py-1 rounded bg-brand-600 text-white text-xs"
                        >
                          Approve KYC
                        </button>
                      )}
                      {r.cashHeld > 0 && (
                        <button
                          onClick={() => handleAction(r._id, 'clear_cash')}
                          className="px-2.5 py-1 rounded border border-brand-300 text-brand-700 text-xs"
                        >
                          Reconcile Cash
                        </button>
                      )}
                      {r.status !== 'blocked' ? (
                        <button
                          onClick={() => handleAction(r._id, 'block')}
                          className="px-2.5 py-1 rounded bg-rose-50 text-rose-700 text-xs border border-rose-200"
                        >
                          Block
                        </button>
                      ) : (
                        <button
                          onClick={() => handleAction(r._id, 'unblock')}
                          className="px-2.5 py-1 rounded bg-brand-100 text-brand-800 text-xs"
                        >
                          Unblock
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
