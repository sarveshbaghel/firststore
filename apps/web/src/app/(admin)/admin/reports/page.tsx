'use client';

import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiFetch } from '@/lib/admin/api';

const REPORT_TYPES = [
  { id: 'sales', label: 'Sales' },
  { id: 'store_scorecard', label: 'Store Scorecard' },
  { id: 'delivery', label: 'Delivery & Riders' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'customer', label: 'Customers' },
  { id: 'promotions', label: 'Promotions' },
  { id: 'finance', label: 'Finance' },
  { id: 'acquisition', label: 'Daily Acquisition' },
  { id: 'feedback', label: 'Customer Feedback' },
];

export default function ReportsPage() {
  const [type, setType] = useState('sales');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [generatedAt, setGeneratedAt] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch<{ rows: Record<string, unknown>[]; generatedAt: string }>(
      `/reports/summary?type=${type}`
    )
      .then((res) => {
        setRows(res.rows);
        setGeneratedAt(res.generatedAt);
      })
      .finally(() => setLoading(false));
  }, [type]);

  function exportCsv() {
    if (rows.length === 0) return;
    const headers = Object.keys(rows[0]);
    const csvLines = [
      `Report,${type},GeneratedAt,${generatedAt}`,
      headers.join(','),
      ...rows.map((r) => headers.map((h) => JSON.stringify(r[h] ?? '')).join(',')),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `firststore-${type}-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <AdminShell
      title="Reports"
      actions={
        <button
          onClick={exportCsv}
          disabled={rows.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-espresso-600 disabled:bg-espresso-200 text-white text-sm font-medium"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      }
    >
      <div className="flex gap-2 flex-wrap mb-4">
        {REPORT_TYPES.map((rt) => (
          <button
            key={rt.id}
            onClick={() => setType(rt.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium ${
              type === rt.id
                ? 'bg-espresso-600 text-white'
                : 'bg-white border border-espresso-200 text-espresso-700 hover:bg-espresso-100'
            }`}
          >
            {rt.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-espresso-200 overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-espresso-500">Generating report...</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-espresso-500">No data for this report.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-espresso-50 text-espresso-700 border-b border-espresso-200">
                <tr>
                  {columns.map((c, cIdx) => (
                    <th
                      key={c}
                      className={`px-4 py-3 font-medium capitalize ${
                        cIdx === 0 ? 'sticky left-0 bg-espresso-50 z-10' : ''
                      }`}
                    >
                      {c.replace(/([A-Z])/g, ' $1')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso-100">
                {rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-espresso-50/50">
                    {columns.map((c, cIdx) => (
                      <td
                        key={c}
                        className={`px-4 py-3 text-espresso-900 ${
                          cIdx === 0 ? 'sticky left-0 bg-white z-10 font-medium' : ''
                        }`}
                      >
                        {String(r[c] ?? '—')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
