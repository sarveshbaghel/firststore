'use client';

import React, { useEffect, useState } from 'react';
import { Download, IndianRupee, Lock, Receipt } from 'lucide-react';
import { partnerFetch } from '@/lib/partner/api';
import { usePartner } from '@/lib/partner/partner-context';

export default function PartnerEarningsPage() {
  const { activeStoreId, staff } = usePartner();
  const [data, setData] = useState<{
    totals: {
      grossSales: number;
      platformFee: number;
      refunds: number;
      netPayable: number;
      orderCount: number;
    };
    orders: any[];
    settlements: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [disputeAmt, setDisputeAmt] = useState('');
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeNote, setDisputeNote] = useState('');
  const [disputeMsg, setDisputeMsg] = useState('');

  useEffect(() => {
    if (!activeStoreId || !staff || staff.role === 'picker') {
      setLoading(false);
      return;
    }
    setLoading(true);
    partnerFetch<any>(`/v1/partner/stores/${activeStoreId}/earnings`)
      .then((res) => setData(res))
      .catch((err) => setError(err?.message || 'Failed to load earnings'))
      .finally(() => setLoading(false));
  }, [activeStoreId, staff?.role]);

  if (staff?.role === 'picker') {
    return (
      <div className="bg-surface rounded-2xl border border-border p-10 text-center space-y-2">
        <Lock className="h-10 w-10 text-text-secondary mx-auto" />
        <h1 className="text-lg font-bold text-text-primary">Access Restricted</h1>
        <p className="text-sm text-text-secondary">
          Store earnings and settlement statements are only visible to Store Managers and Franchise Owners.
        </p>
      </div>
    );
  }

  const exportCsv = () => {
    if (!data?.orders?.length) return;
    const rows = [
      ['OrderNumber', 'Date', 'PaymentMode', 'TotalINR'],
      ...data.orders.map((o) => [
        o.orderNumber,
        new Date(o.createdAt).toISOString(),
        o.paymentMode || '',
        String(o.bill?.grandTotal ?? o.total ?? 0),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `firststore-earnings-${activeStoreId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const submitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    setDisputeMsg('');
    setError('');
    try {
      await partnerFetch(`/v1/partner/stores/${activeStoreId}/disputes`, {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(disputeAmt),
          reason: disputeReason.trim(),
          note: disputeNote.trim(),
        }),
      });
      setDisputeAmt('');
      setDisputeReason('');
      setDisputeNote('');
      setDisputeMsg('Deduction dispute submitted to Finance.');
    } catch (err: any) {
      setError(err?.message || 'Failed to submit dispute');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Earnings & Settlements</h1>
          <p className="text-xs text-text-secondary">
            Order-wise payout breakup and weekly franchise settlement statements.
          </p>
        </div>
        {data && (
          <button
            type="button"
            onClick={exportCsv}
            className="min-h-[44px] px-4 rounded-xl border border-border bg-surface text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
        )}
      </div>

      {disputeMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
          {disputeMsg}
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-xl bg-surface border border-border animate-pulse" />
          ))}
        </div>
      ) : data ? (
        <>
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'Gross Sales', value: `₹${Math.round(data.totals.grossSales)}` },
              { label: 'Platform Fee', value: `-₹${Math.round(data.totals.platformFee)}` },
              { label: 'Refund Deductions', value: `-₹${Math.round(data.totals.refunds)}` },
              { label: 'Net Payable', value: `₹${Math.round(data.totals.netPayable)}`, highlight: true },
            ].map((c) => (
              <div
                key={c.label}
                className={`rounded-2xl border p-4 shadow-sm ${
                  c.highlight ? 'bg-primary text-white border-primary' : 'bg-surface border-border'
                }`}
              >
                <p className={`text-xs font-medium ${c.highlight ? 'text-emerald-100' : 'text-text-secondary'}`}>
                  {c.label}
                </p>
                <p className="text-2xl font-bold mt-1">{c.value}</p>
              </div>
            ))}
          </section>

          {staff?.role === 'owner' && (
            <section className="bg-surface rounded-2xl border border-border p-4 sm:p-5 space-y-3 shadow-sm">
              <div className="flex items-center gap-2">
                <IndianRupee className="h-5 w-5 text-primary" />
                <h2 className="text-base font-bold">Weekly Settlements</h2>
              </div>
              {data.settlements.length === 0 ? (
                <p className="text-sm text-text-secondary">No settlement batches generated yet.</p>
              ) : (
                <div className="divide-y divide-border">
                  {data.settlements.map((s) => (
                    <div
                      key={s._id || s.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-bold">{s.batchNumber}</p>
                        <p className="text-xs text-text-secondary">
                          {s.orderCount} orders • Gross ₹{s.grossSales} • Fee ₹{s.platformFee}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-base font-bold text-primary">₹{s.netPayable}</span>
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-background border border-border uppercase">
                          {s.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="bg-surface rounded-2xl border border-border p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-primary" />
              <h2 className="text-base font-bold">Recent Delivered Orders ({data.orders.length})</h2>
            </div>
            {data.orders.length === 0 ? (
              <p className="text-sm text-text-secondary">No delivered orders yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.orders.map((o) => (
                  <div
                    key={o._id || o.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm"
                  >
                    <div>
                      <p className="font-semibold">{o.orderNumber}</p>
                      <p className="text-xs text-text-secondary">
                        {new Date(o.createdAt).toLocaleString('en-IN')} • {o.paymentMethod?.toUpperCase()}
                      </p>
                    </div>
                    <p className="font-bold text-text-primary">₹{o.total}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
          <section className="bg-surface rounded-2xl border border-border p-4 sm:p-5 space-y-3 shadow-sm">
            <h2 className="text-base font-bold">Raise Deduction Dispute</h2>
            <form onSubmit={submitDispute} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="number"
                min={1}
                required
                value={disputeAmt}
                onChange={(e) => setDisputeAmt(e.target.value)}
                placeholder="Disputed amount (₹)"
                className="min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
              />
              <input
                type="text"
                required
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Reason (e.g. Wrong penalty)"
                className="min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
              />
              <input
                type="text"
                required
                value={disputeNote}
                onChange={(e) => setDisputeNote(e.target.value)}
                placeholder="Details / Order #"
                className="min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
              />
              <button
                type="submit"
                className="sm:col-span-3 min-h-[44px] px-5 rounded-xl bg-primary text-white text-sm font-bold w-fit"
              >
                Submit Dispute
              </button>
            </form>
          </section>
        </>
      ) : null}
    </div>
  );
}
