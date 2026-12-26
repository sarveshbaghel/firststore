'use client';

import React, { useEffect, useState } from 'react';
import { formatISTDateTime } from '@firststore/shared';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiFetch } from '@/lib/admin/api';

interface AuditRow {
  _id: string;
  actorName: string;
  actorRole: string;
  event: string;
  objectType: string;
  objectId?: string;
  ipAddress?: string;
  createdAt: string;
}

export default function SettingsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ items: AuditRow[] }>('/audit-logs')
      .then((res) => setLogs(res.items))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell title="Users, Roles & Audit Log">
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Immutable Audit Log (PRD 16.12)</h2>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading audit logs...</div>
        ) : logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No audit events recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="sticky left-0 bg-slate-50 z-10 px-4 py-3 font-medium">Time</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Event</th>
                  <th className="px-4 py-3 font-medium">Object</th>
                  <th className="px-4 py-3 font-medium">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l._id} className="hover:bg-slate-50">
                    <td className="sticky left-0 bg-white z-10 px-4 py-3 text-xs text-slate-500">
                      {formatISTDateTime(l.createdAt)}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{l.actorName}</td>
                    <td className="px-4 py-3 text-xs uppercase text-slate-600">{l.actorRole}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-800">{l.event}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {l.objectType} {l.objectId ? `(${l.objectId.slice(-6)})` : ''}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {l.ipAddress || '—'}
                    </td>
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
