'use client';

import React, { useEffect, useState } from 'react';
import { Clock, Lock, Save } from 'lucide-react';
import { partnerFetch } from '@/lib/partner/api';
import { usePartner } from '@/lib/partner/partner-context';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function PartnerSettingsPage() {
  const { activeStoreId, staff } = usePartner();
  const [maxOrders, setMaxOrders] = useState(15);
  const [scheduledClose, setScheduledClose] = useState('23:00');
  const [hours, setHours] = useState(() =>
    DAYS.map((_, idx) => ({ day: idx, openTime: '07:00', closeTime: '23:00', isClosed: false }))
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!activeStoreId || staff?.role === 'picker') {
      setLoading(false);
      return;
    }
    partnerFetch<{ settings: any }>(`/v1/partner/stores/${activeStoreId}/settings`)
      .then((res) => {
        if (res.settings?.maxOrdersAtOnce) setMaxOrders(res.settings.maxOrdersAtOnce);
        if (res.settings?.scheduledCloseTime) setScheduledClose(res.settings.scheduledCloseTime);
        if (res.settings?.openingHours?.length === 7) setHours(res.settings.openingHours);
      })
      .catch((e) => setErr(e?.message || 'Unable to load store settings'))
      .finally(() => setLoading(false));
  }, [activeStoreId, staff?.role]);

  if (staff?.role === 'picker') {
    return (
      <div className="bg-surface rounded-2xl border border-border p-10 text-center space-y-2">
        <Lock className="h-10 w-10 text-text-secondary mx-auto" />
        <h1 className="text-lg font-bold">Access Restricted</h1>
        <p className="text-sm text-text-secondary">Only Owners and Store Managers can edit store settings.</p>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    setErr('');
    try {
      await partnerFetch(`/v1/partner/stores/${activeStoreId}/settings`, {
        method: 'PATCH',
        body: JSON.stringify({
          maxOrdersAtOnce: Number(maxOrders),
          scheduledCloseTime: scheduledClose,
          openingHours: hours,
        }),
      });
      setMsg('Store hours and capacity saved.');
    } catch (e: any) {
      setErr(e?.message || 'Failed to save settings');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold">Store Hours & Capacity</h1>
        <p className="text-xs text-text-secondary">Configure weekly opening hours, closing time, and max concurrent orders.</p>
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">{msg}</div>}
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{err}</div>}

      {loading ? (
        <div className="h-48 rounded-2xl bg-surface border border-border animate-pulse" />
      ) : (
        <form onSubmit={handleSave} className="bg-surface rounded-2xl border border-border p-5 space-y-5 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Max Concurrent Orders</label>
              <input
                type="number"
                min={1}
                max={100}
                value={maxOrders}
                onChange={(e) => setMaxOrders(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-text-secondary mb-1">Scheduled Closing Time</label>
              <input
                type="time"
                value={scheduledClose}
                onChange={(e) => setScheduledClose(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-sm font-bold flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-primary" /> Weekly Opening Hours
            </h2>
            <div className="divide-y divide-border rounded-xl border border-border">
              {hours.map((h, idx) => (
                <div key={h.day} className="p-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="w-12 font-bold">{DAYS[h.day]}</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      disabled={h.isClosed}
                      value={h.openTime}
                      onChange={(e) =>
                        setHours((prev) => prev.map((x, i) => (i === idx ? { ...x, openTime: e.target.value } : x)))
                      }
                      className="min-h-[40px] px-2 rounded-lg border border-border text-xs"
                    />
                    <span>to</span>
                    <input
                      type="time"
                      disabled={h.isClosed}
                      value={h.closeTime}
                      onChange={(e) =>
                        setHours((prev) => prev.map((x, i) => (i === idx ? { ...x, closeTime: e.target.value } : x)))
                      }
                      className="min-h-[40px] px-2 rounded-lg border border-border text-xs"
                    />
                  </div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={h.isClosed}
                      onChange={(e) =>
                        setHours((prev) => prev.map((x, i) => (i === idx ? { ...x, isClosed: e.target.checked } : x)))
                      }
                    />
                    Closed
                  </label>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-6 rounded-xl bg-primary text-white text-sm font-bold inline-flex items-center gap-2"
          >
            <Save className="h-4 w-4" />
            <span>{busy ? 'Saving...' : 'Save Store Settings'}</span>
          </button>
        </form>
      )}
    </div>
  );
}
