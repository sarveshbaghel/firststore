'use client';

import React, { useState } from 'react';
import { formatINR } from '@firststore/shared';
import { Bike, ShieldAlert, Wallet } from 'lucide-react';

export default function RiderHomePage() {
  const [online, setOnline] = useState(false);

  return (
    <div className="max-w-md mx-auto min-h-screen bg-white shadow-sm flex flex-col p-4 space-y-4">
      <header className="flex items-center justify-between pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <Bike className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-semibold text-slate-900 text-sm">FirstStore Rider</h1>
            <p className="text-xs text-slate-500">
              {online ? 'Online – waiting for orders' : 'Offline'}
            </p>
          </div>
        </div>
        <button
          onClick={() => setOnline((v) => !v)}
          className={`px-4 py-1.5 rounded-full text-xs font-semibold ${
            online ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
          }`}
        >
          {online ? 'Go Offline' : 'Go Online'}
        </button>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="text-xs text-slate-500">Today&apos;s Earnings</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{formatINR(0)}</div>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
          <div className="text-xs text-slate-500 flex items-center gap-1">
            <Wallet className="w-3.5 h-3.5" /> COD Cash Held
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1">{formatINR(0)}</div>
        </div>
      </div>

      <div className="p-4 rounded-xl border border-slate-200 text-sm text-slate-600 flex-1">
        {online
          ? 'Waiting for nearest store dispatch offer (20-second countdown, 100m geofence check, 4-digit handover & delivery OTP).'
          : 'Tap "Go Online" with location enabled to start receiving delivery offers.'}
      </div>

      <button className="w-full py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold flex items-center justify-center gap-2">
        <ShieldAlert className="w-4 h-4" />
        Hold 2s for Emergency SOS
      </button>
    </div>
  );
}
