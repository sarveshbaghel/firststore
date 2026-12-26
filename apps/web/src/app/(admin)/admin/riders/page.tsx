'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { formatINR } from '@firststore/shared';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiFetch } from '@/lib/admin/api';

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
  const [tab, setTab] = useState<'riders' | 'cod' | 'sos' | 'config'>('riders');
  const [riders, setRiders] = useState<RiderRow[]>([]);
  const [deposits, setDeposits] = useState<any[]>([]);
  const [sosList, setSosList] = useState<any[]>([]);
  const [riderConfig, setRiderConfig] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, dRes, sRes, cRes] = await Promise.all([
        apiFetch<{ items: RiderRow[] }>('/riders'),
        apiFetch<{ items: any[] }>('/riders/cod-deposits').catch(() => ({ items: [] })),
        apiFetch<{ items: any[] }>('/riders/sos').catch(() => ({ items: [] })),
        apiFetch<{ rider: any }>('/riders/config').catch(() => ({ rider: null })),
      ]);
      setRiders(rRes.items);
      setDeposits(dRes.items);
      setSosList(sRes.items);
      setRiderConfig(cRes.rider);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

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
    loadAll();
  }

  async function handleDepositAction(entryId: string, action: 'confirm' | 'reject') {
    await apiFetch(`/riders/cod-deposits/${entryId}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    setMsg(`COD deposit ${action}ed.`);
    loadAll();
  }

  async function handleSosAction(id: string, action: 'acknowledge' | 'resolve') {
    await apiFetch(`/riders/sos/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
    setMsg(`SOS ${action}d.`);
    loadAll();
  }

  async function handleSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch('/riders/config', {
      method: 'PATCH',
      body: JSON.stringify({ rider: riderConfig }),
    });
    setMsg('Rider dispatch & payout config saved.');
  }

  return (
    <AdminShell title="Riders, KYC, COD & SOS">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'riders', label: `Riders (${riders.length})` },
            { id: 'cod', label: `COD Deposits (${deposits.length})` },
            { id: 'sos', label: `SOS Inbox (${sosList.filter((s) => s.status === 'open').length})` },
            { id: 'config', label: 'Dispatch Config' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold border ${
                tab === t.id
                  ? 'bg-espresso-600 text-white border-espresso-600'
                  : 'bg-white text-espresso-700 border-espresso-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {msg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-sm text-emerald-800">
            {msg}
          </div>
        )}

        {tab === 'riders' && (
          <div className="bg-white rounded-xl border border-espresso-200 overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-espresso-500">Loading riders...</div>
            ) : riders.length === 0 ? (
              <div className="p-8 text-center text-sm text-espresso-500">No riders found.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left whitespace-nowrap">
                  <thead className="bg-espresso-50 text-espresso-700 border-b border-espresso-200">
                    <tr>
                      <th className="sticky left-0 bg-espresso-50 z-10 px-4 py-3 font-medium">Code</th>
                      <th className="px-4 py-3 font-medium">Rider</th>
                      <th className="px-4 py-3 font-medium">City / Store</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Deliveries</th>
                      <th className="px-4 py-3 font-medium">COD Held</th>
                      <th className="px-4 py-3 font-medium">Strikes</th>
                      <th className="px-4 py-3 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-espresso-100">
                    {riders.map((r) => (
                      <tr key={r._id} className="hover:bg-espresso-50/50">
                        <td className="sticky left-0 bg-white z-10 px-4 py-3 font-mono text-xs font-semibold">
                          {r.riderCode}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-espresso-900">{r.name}</div>
                          <div className="text-xs text-espresso-500">
                            {r.phone} · {r.vehicleType.toUpperCase()}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-espresso-700">
                          {r.city} {r.assignedStoreId ? `(${r.assignedStoreId.code})` : ''}
                        </td>
                        <td className="px-4 py-3">
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-espresso-100 text-espresso-800 uppercase">
                            {r.status} · {r.availability}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {r.deliveriesCount} ({r.rating.toFixed(1)}★)
                        </td>
                        <td className="px-4 py-3 font-semibold">{formatINR(r.cashHeld)}</td>
                        <td className="px-4 py-3">{r.strikes}/3</td>
                        <td className="px-4 py-3 flex gap-2">
                          {(r.status === 'applied' || r.status === 'under_review') && (
                            <button
                              onClick={() => handleAction(r._id, 'approve')}
                              className="px-2.5 py-1 rounded bg-espresso-600 text-white text-xs"
                            >
                              Approve KYC
                            </button>
                          )}
                          {r.cashHeld > 0 && (
                            <button
                              onClick={() => handleAction(r._id, 'clear_cash')}
                              className="px-2.5 py-1 rounded border border-espresso-300 text-espresso-700 text-xs"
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
                              className="px-2.5 py-1 rounded bg-espresso-100 text-espresso-800 text-xs"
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
        )}

        {tab === 'cod' && (
          <div className="bg-white rounded-xl border border-espresso-200 p-4 space-y-3">
            {deposits.length === 0 ? (
              <p className="text-sm text-espresso-500">No pending COD deposit requests.</p>
            ) : (
              deposits.map((d) => (
                <div
                  key={d._id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-espresso-100 pb-3"
                >
                  <div>
                    <p className="text-sm font-bold">
                      {d.riderId?.name} ({d.riderId?.riderCode}) — {formatINR(d.amount)}
                    </p>
                    <p className="text-xs text-espresso-500">
                      To: {d.depositedTo} • Ref: {d.reference || '—'}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleDepositAction(d._id, 'confirm')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => handleDepositAction(d._id, 'reject')}
                      className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'sos' && (
          <div className="bg-white rounded-xl border border-espresso-200 p-4 space-y-3">
            {sosList.length === 0 ? (
              <p className="text-sm text-espresso-500">No SOS incidents.</p>
            ) : (
              sosList.map((s) => (
                <div
                  key={s._id}
                  className="flex flex-wrap items-center justify-between gap-3 border-b border-espresso-100 pb-3"
                >
                  <div>
                    <p className="text-sm font-bold text-rose-700">
                      {s.riderId?.name} ({s.riderId?.phone}) — {s.status.toUpperCase()}
                    </p>
                    <p className="text-xs text-espresso-500">
                      Location: {s.location?.lat?.toFixed(4)}, {s.location?.lng?.toFixed(4)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {s.status === 'open' && (
                      <button
                        onClick={() => handleSosAction(s._id, 'acknowledge')}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-semibold"
                      >
                        Acknowledge
                      </button>
                    )}
                    {s.status !== 'resolved' && (
                      <button
                        onClick={() => handleSosAction(s._id, 'resolve')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'config' && riderConfig && (
          <form onSubmit={handleSaveConfig} className="bg-white rounded-xl border border-espresso-200 p-5 space-y-4 max-w-xl">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">COD Limit (₹)</label>
                <input
                  type="number"
                  value={riderConfig.codLimit}
                  onChange={(e) => setRiderConfig({ ...riderConfig, codLimit: Number(e.target.value) })}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-espresso-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Offer TTL (seconds)</label>
                <input
                  type="number"
                  value={riderConfig.offerTtlSeconds}
                  onChange={(e) => setRiderConfig({ ...riderConfig, offerTtlSeconds: Number(e.target.value) })}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-espresso-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Geofence (meters)</label>
                <input
                  type="number"
                  value={riderConfig.geofenceMeters}
                  onChange={(e) => setRiderConfig({ ...riderConfig, geofenceMeters: Number(e.target.value) })}
                  className="w-full min-h-[40px] px-3 rounded-lg border border-espresso-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Base Payout (₹)</label>
                <input
                  type="number"
                  value={riderConfig.payout?.base ?? 25}
                  onChange={(e) =>
                    setRiderConfig({
                      ...riderConfig,
                      payout: { ...riderConfig.payout, base: Number(e.target.value) },
                    })
                  }
                  className="w-full min-h-[40px] px-3 rounded-lg border border-espresso-200 text-sm"
                />
              </div>
            </div>
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-espresso-600 text-white text-xs font-bold">
              Save Config
            </button>
          </form>
        )}
      </div>
    </AdminShell>
  );
}
