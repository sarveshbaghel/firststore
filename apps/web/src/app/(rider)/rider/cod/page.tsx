'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { formatINR } from '@firststore/shared';
import { Wallet } from 'lucide-react';
import { riderFetch } from '@/lib/rider/api';
import { useRider } from '@/lib/rider/rider-context';

export default function RiderCodPage() {
  const { refreshMe } = useRider();
  const [data, setData] = useState<{
    cashHeld: number;
    codLimit: number;
    percentUsed: number;
    entries: any[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState('');
  const [depositedTo, setDepositedTo] = useState('FirstStore Malviya Nagar');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await riderFetch<any>('/v1/rider/cod-ledger');
      setData(res);
    } catch (e: any) {
      setErr(e?.message || 'Unable to load COD ledger');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      await riderFetch('/v1/rider/cod-deposit', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(amount),
          depositedTo: depositedTo.trim(),
          reference: reference.trim() || undefined,
        }),
      });
      setAmount('');
      setReference('');
      setMsg('Deposit request logged! Cash balance clears once Partner or Admin confirms it.');
      await Promise.all([load(), refreshMe()]);
    } catch (e: any) {
      setErr(e?.message || 'Failed to log deposit');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">COD Cash Ledger</h1>

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium">
          {err}
        </div>
      )}

      {loading ? (
        <div className="h-32 rounded-2xl bg-surface border border-border animate-pulse" />
      ) : data ? (
        <>
          <div className="bg-surface rounded-2xl border border-border p-4 space-y-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-text-secondary flex items-center gap-1">
                <Wallet className="h-4 w-4 text-primary" /> Cash in Hand
              </span>
              <span className="text-xs font-bold">{data.percentUsed}% of limit</span>
            </div>
            <p className="text-2xl font-extrabold">
              {formatINR(data.cashHeld)}{' '}
              <span className="text-sm font-medium text-text-secondary">/ {formatINR(data.codLimit)}</span>
            </p>
            <div className="h-2.5 rounded-full bg-background overflow-hidden">
              <div
                className={`h-full ${
                  data.percentUsed >= 100
                    ? 'bg-red-600'
                    : data.percentUsed >= 80
                    ? 'bg-accent'
                    : 'bg-primary'
                }`}
                style={{ width: `${data.percentUsed}%` }}
              />
            </div>
          </div>

          {data.cashHeld > 0 && (
            <form onSubmit={handleDeposit} className="bg-surface rounded-2xl border border-border p-4 space-y-3 shadow-sm">
              <h2 className="text-base font-bold">Log Cash Deposit</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="number"
                  min={1}
                  max={data.cashHeld}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={`Amount (max ₹${data.cashHeld})`}
                  className="min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
                />
                <input
                  type="text"
                  required
                  value={depositedTo}
                  onChange={(e) => setDepositedTo(e.target.value)}
                  placeholder="Store or Hub name"
                  className="min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
                />
              </div>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Receipt / UTR reference (optional)"
                className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] rounded-xl bg-primary text-white font-bold text-sm"
              >
                {busy ? 'Submitting...' : 'Submit Deposit Request'}
              </button>
            </form>
          )}

          <section className="bg-surface rounded-2xl border border-border p-4 space-y-2 shadow-sm">
            <h2 className="text-base font-bold">Ledger History</h2>
            {data.entries.length === 0 ? (
              <p className="text-sm text-text-secondary py-4 text-center">No COD entries yet.</p>
            ) : (
              <div className="divide-y divide-border">
                {data.entries.map((e) => (
                  <div key={e._id} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold capitalize">{String(e.type).replace(/_/g, ' ')}</p>
                      <p className="text-xs text-text-secondary">
                        {e.orderId?.orderNumber || e.depositedTo || e.note || 'COD'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold">₹{e.amount}</p>
                      <p className="text-[11px] text-text-secondary">Bal: ₹{e.balanceAfter}</p>
                    </div>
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
