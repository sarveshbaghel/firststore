'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { formatINR } from '@firststore/shared';
import { RefreshCw, AlertTriangle, Store as StoreIcon, ShoppingBag } from 'lucide-react';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiFetch } from '@/lib/admin/api';

interface DashboardSummary {
  kpis: {
    ordersToday: number;
    gmv: number;
    aov: number;
    activeStores: number;
    totalStores: number;
    activeFranchises: number;
    deliveredToday: number;
  };
  liveOrderBoard: {
    placed: number;
    packing: number;
    packed: number;
    withRider: number;
    delivered: number;
    cancelled: number;
  };
  alerts: {
    stuckOrders: number;
    offlineStores: { id: string; name: string; city: string }[];
  };
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      const res = await apiFetch<DashboardSummary>('/dashboard/summary');
      setData(res);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  // PRD 11.4 & 16.3: refresh live order board every 15 seconds
  useEffect(() => {
    loadSummary();
    const interval = setInterval(loadSummary, 15000);
    return () => clearInterval(interval);
  }, [loadSummary]);

  return (
    <AdminShell
      title="Network Dashboard"
      actions={
        <button
          onClick={loadSummary}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700"
        >
          <RefreshCw className="w-4 h-4" />
          Refresh
        </button>
      }
    >
      {loading && !data ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-xl bg-white border border-rose-200 text-center">
          <p className="text-sm text-rose-600 mb-3">{error}</p>
          <button
            onClick={loadSummary}
            className="px-4 py-2 rounded-lg bg-espresso-600 text-white text-sm font-medium"
          >
            Retry
          </button>
        </div>
      ) : data ? (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Orders Today" value={data.kpis.ordersToday.toLocaleString('en-IN')} />
            <KpiCard label="GMV Today" value={formatINR(data.kpis.gmv)} />
            <KpiCard label="Average Order Value" value={formatINR(data.kpis.aov)} />
            <KpiCard
              label="Active Stores"
              value={`${data.kpis.activeStores} / ${data.kpis.totalStores}`}
            />
          </div>

          {/* Live Order Board */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-espresso-600" />
                <h2 className="text-base font-semibold text-slate-900">Live Order Board</h2>
              </div>
              <span className="text-xs text-slate-500">Auto-refreshes every 15s</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <BoardCell label="Placed" count={data.liveOrderBoard.placed} tone="amber" />
              <BoardCell label="Packing" count={data.liveOrderBoard.packing} tone="blue" />
              <BoardCell label="Packed" count={data.liveOrderBoard.packed} tone="indigo" />
              <BoardCell label="With Rider" count={data.liveOrderBoard.withRider} tone="purple" />
              <BoardCell label="Delivered" count={data.liveOrderBoard.delivered} tone="emerald" />
              <BoardCell label="Cancelled" count={data.liveOrderBoard.cancelled} tone="rose" />
            </div>
          </div>

          {/* Alerts */}
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="w-5 h-5 text-amber-500" />
              <h2 className="text-base font-semibold text-slate-900">Operational Alerts</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-700">Orders stuck in Placed (&gt;1 min)</span>
                <span
                  className={`font-semibold px-2.5 py-0.5 rounded-full text-xs ${
                    data.alerts.stuckOrders > 0
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {data.alerts.stuckOrders}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="text-slate-700 flex items-center gap-2">
                  <StoreIcon className="w-4 h-4 text-slate-500" />
                  Stores missing heartbeat (&gt;2 min)
                </span>
                <span
                  className={`font-semibold px-2.5 py-0.5 rounded-full text-xs ${
                    data.alerts.offlineStores.length > 0
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {data.alerts.offlineStores.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </AdminShell>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-5">
      <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">{label}</div>
      <div className="mt-2 text-2xl font-bold text-slate-900">{value}</div>
    </div>
  );
}

function BoardCell({
  label,
  count,
  tone,
}: {
  label: string;
  count: number;
  tone: 'amber' | 'blue' | 'indigo' | 'purple' | 'emerald' | 'rose';
}) {
  const tones = {
    amber: 'bg-amber-50 border-amber-200 text-amber-800',
    blue: 'bg-sky-50 border-sky-200 text-sky-800',
    indigo: 'bg-indigo-50 border-indigo-200 text-indigo-800',
    purple: 'bg-purple-50 border-purple-200 text-purple-800',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    rose: 'bg-rose-50 border-rose-200 text-rose-800',
  };
  return (
    <div className={`p-3 rounded-lg border ${tones[tone]}`}>
      <div className="text-xs font-medium">{label}</div>
      <div className="text-xl font-bold mt-1">{count}</div>
    </div>
  );
}
