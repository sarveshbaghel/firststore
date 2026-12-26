'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { formatINR } from '@firststore/shared';
import { Plus } from 'lucide-react';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiFetch, ApiError } from '@/lib/admin/api';

interface CouponRow {
  _id: string;
  code: string;
  type: string;
  value: number;
  minCartValue: number;
  usedCount: number;
  usageLimitTotal: number;
  isActive: boolean;
}

export default function PromotionsPage() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: '',
    type: 'flat',
    value: 50,
    minCartValue: 199,
    maxDiscount: 50,
    validFrom: new Date().toISOString().slice(0, 10),
    validTo: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });

  const load = useCallback(async () => {
    const res = await apiFetch<{ items: CouponRow[] }>('/promotions/coupons');
    setCoupons(res.items);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/promotions/coupons', { method: 'POST', body: JSON.stringify(form) });
      setShowAdd(false);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.fieldErrors?.[0]?.message || err.message : 'Failed');
    }
  }

  async function toggle(id: string) {
    await apiFetch(`/promotions/coupons/${id}/toggle`, { method: 'PATCH' });
    load();
  }

  return (
    <AdminShell
      title="Promotions & Coupons"
      actions={
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-espresso-600 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          New Coupon
        </button>
      }
    >
      <div className="bg-white rounded-xl border border-espresso-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="bg-espresso-50 text-espresso-700 border-b border-espresso-200">
              <tr>
                <th className="sticky left-0 bg-espresso-50 z-10 px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Value</th>
                <th className="px-4 py-3 font-medium">Min Cart</th>
                <th className="px-4 py-3 font-medium">Redemptions</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-espresso-100">
              {coupons.map((c) => (
                <tr key={c._id} className="hover:bg-espresso-50/50">
                  <td className="sticky left-0 bg-white z-10 px-4 py-3 font-mono font-bold text-espresso-900">{c.code}</td>
                <td className="px-4 py-3 uppercase text-xs">{c.type.replace('_', ' ')}</td>
                <td className="px-4 py-3">{c.type === 'percent' ? `${c.value}%` : formatINR(c.value)}</td>
                <td className="px-4 py-3">{formatINR(c.minCartValue)}</td>
                <td className="px-4 py-3">{c.usedCount} / {c.usageLimitTotal}</td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => toggle(c._id)}
                    className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      c.isActive ? 'bg-espresso-600 text-white' : 'bg-espresso-100 text-espresso-600'
                    }`}
                  >
                    {c.isActive ? 'Active' : 'Paused'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md p-5 sm:p-6 shadow-xl border border-espresso-200 max-h-[90dvh] overflow-y-auto">
            <h2 className="text-lg font-semibold mb-4">Create Coupon</h2>
            {error && <div className="mb-3 p-2 bg-rose-50 text-rose-700 text-xs rounded">{error}</div>}
            <form onSubmit={handleCreate} className="space-y-3 text-base sm:text-sm">
              <input
                required
                placeholder="Code (e.g. FESTIVE50)"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                className="w-full min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg font-mono"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg bg-white"
                >
                  <option value="flat">Flat ₹</option>
                  <option value="percent">Percent %</option>
                  <option value="free_delivery">Free Delivery</option>
                </select>
                <input
                  type="number"
                  required
                  value={form.value}
                  onChange={(e) => setForm({ ...form, value: Number(e.target.value) })}
                  className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="date"
                  value={form.validFrom}
                  onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                  className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg"
                />
                <input
                  type="date"
                  value={form.validTo}
                  onChange={(e) => setForm({ ...form, validTo: e.target.value })}
                  className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg"
                />
              </div>
              <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowAdd(false)} className="min-h-[44px] px-4 py-2 border rounded-lg">
                  Cancel
                </button>
                <button type="submit" className="min-h-[44px] px-4 py-2 bg-espresso-600 text-white rounded-lg font-medium">
                  Save Coupon
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
