'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@firststore/shared';
import { IndianRupee } from 'lucide-react';
import { riderFetch } from '@/lib/rider/api';

export default function RiderEarningsPage() {
  const [range, setRange] = useState<'today' | 'week' | 'month'>('today');
  const [data, setData] = useState<{
    totals: { deliveryFee: number; tip: number; incentive: number; total: number; tripCount: number };
    items: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await riderFetch<any>(`/v1/rider/earnings?range=${range}`);
      setData(res);
    } catch (e: any) {
      setError(e?.message || 'Unable to load earnings');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold">Earnings</h1>
        <div className="flex gap-1.5">
          {(['today', 'week', 'month'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold capitalize border ${
                range === r ? 'bg-primary text-white border-primary' : 'bg-surface border-border text-text-secondary'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {loading ? (
        <div className="h-32 rounded-2xl bg-surface border border-border animate-pulse" />
      ) : data ? (
        <>
          <div className="bg-primary text-white rounded-2xl p-5 shadow-sm space-y-3">
            <p className="text-xs uppercase font-bold text-emerald-100">Total Payout ({range})</p>
            <p className="text-3xl font-extrabold">{formatINR(data.totals.total)}</p>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-600 text-xs">
              <div>
                <p className="text-emerald-100">Base + Dist</p>
                <p className="font-bold text-sm">{formatINR(data.totals.deliveryFee)}</p>
              </div>
              <div>
                <p className="text-emerald-100">Tips</p>
                <p className="font-bold text-sm">{formatINR(data.totals.tip)}</p>
              </div>
              <div>
                <p className="text-emerald-100">Incentives</p>
                <p className="font-bold text-sm">{formatINR(data.totals.incentive)}</p>
              </div>
            </div>
          </div>

          <section className="bg-surface rounded-2xl border border-border p-4 space-y-3 shadow-sm">
            <h2 className="text-base font-bold">Trips ({data.items.length})</h2>
            {data.items.length === 0 ? (
              <div className="py-8 text-center text-sm text-text-secondary space-y-1">
                <IndianRupee className="h-8 w-8 mx-auto opacity-50" />
                <p>No completed trips in this period.</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {data.items.map((item) => (
                  <div key={item._id} className="py-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-bold">{item.orderId?.orderNumber || 'Order'}</p>
                      <p className="text-xs text-text-secondary">
                        Fee ₹{item.deliveryFee} • Tip ₹{item.tip} • Incentive ₹{item.incentive}
                      </p>
                    </div>
                    <span className="font-bold text-primary">{formatINR(item.total)}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
