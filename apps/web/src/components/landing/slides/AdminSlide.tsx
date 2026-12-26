'use client';

import React from 'react';
import { formatINR } from '@firststore/shared';
import { ShoppingBag } from 'lucide-react';

const KPI_CARDS = [
  { label: 'Orders Today', value: '342' },
  { label: 'GMV Today', value: formatINR(148900) },
  { label: 'Average Order Value', value: formatINR(435) },
  { label: 'Active Stores', value: '12 / 14' },
];

const BOARD_CELLS = [
  { label: 'Placed', count: 8, tone: 'bg-amber-50 border-amber-200 text-amber-800' },
  { label: 'Packing', count: 14, tone: 'bg-blue-50 border-blue-200 text-blue-800' },
  { label: 'Packed', count: 6, tone: 'bg-indigo-50 border-indigo-200 text-indigo-800' },
  { label: 'With Rider', count: 19, tone: 'bg-purple-50 border-purple-200 text-purple-800' },
  { label: 'Delivered', count: 289, tone: 'bg-emerald-50 border-emerald-200 text-emerald-800' },
  { label: 'Cancelled', count: 6, tone: 'bg-rose-50 border-rose-200 text-rose-800' },
];

export function AdminSlide() {
  return (
    <div className="bg-background text-[#3E362E] h-full flex flex-col p-3.5 space-y-3">
      {/* KPI Cards matching apps/admin/src/app/page.tsx */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {KPI_CARDS.map((kpi) => (
          <div key={kpi.label} className="bg-white rounded-xl border border-slate-200 p-2.5">
            <div className="text-[10px] text-slate-500 truncate">{kpi.label}</div>
            <div className="text-sm font-bold text-slate-900 mt-0.5 truncate">{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Live Order Board matching apps/admin/src/app/page.tsx */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex-1">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-1.5">
            <ShoppingBag className="w-4 h-4 text-brand-600" />
            <h3 className="text-xs font-semibold text-slate-900">Live Order Board</h3>
          </div>
          <span className="text-[10px] text-slate-500">15s live sync</span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {BOARD_CELLS.map((cell) => (
            <div key={cell.label} className={`rounded-lg border p-2 ${cell.tone}`}>
              <div className="text-[10px] font-medium">{cell.label}</div>
              <div className="text-base font-bold mt-0.5">{cell.count}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
