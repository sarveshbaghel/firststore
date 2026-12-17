'use client';

import React, { useState } from 'react';
import { formatINR } from '@firststore/shared';
import { PackageCheck, Store, Wallet } from 'lucide-react';

export default function PartnerDashboardPage() {
  const [storeStatus, setStoreStatus] = useState<'open' | 'busy' | 'closed'>('open');

  return (
    <div className="max-w-3xl mx-auto min-h-screen bg-slate-50 p-4 space-y-4">
      <header className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-semibold text-slate-900">FirstStore Malviya Nagar</h1>
            <p className="text-xs text-slate-500">STR-JAI-001 · Partner Dashboard & Picker</p>
          </div>
        </div>
        <select
          value={storeStatus}
          onChange={(e) => setStoreStatus(e.target.value as 'open' | 'busy' | 'closed')}
          className="text-sm font-medium border border-slate-200 rounded-lg px-3 py-1.5 bg-white"
        >
          <option value="open">Open</option>
          <option value="busy">Busy Mode (+15 min)</option>
          <option value="closed">Closed</option>
        </select>
      </header>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">New Orders</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">0</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500">In Packing</div>
          <div className="text-2xl font-bold text-sky-600 mt-1">1</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" /> Today&apos;s Earnings
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{formatINR(0)}</div>
        </div>
      </div>

      <section className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center gap-2 mb-3">
          <PackageCheck className="w-5 h-5 text-emerald-600" />
          <h2 className="font-semibold text-slate-900">Active Picklists (PRD 13.5)</h2>
        </div>
        <p className="text-sm text-slate-600">
          Real-time order alerts, 60-second acceptance countdown, barcode picklist, and 4-digit
          rider handover verification connect via Socket.IO to <code className="font-mono">/v1/orders</code>.
        </p>
      </section>
    </div>
  );
}
