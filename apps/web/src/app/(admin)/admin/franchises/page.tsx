'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { formatISTDateTime } from '@firststore/shared';
import { Plus, Search } from 'lucide-react';
import { AdminShell } from '@/components/admin/AdminShell';
import { apiFetch, ApiError } from '@/lib/admin/api';

interface FranchiseItem {
  _id: string;
  franchiseCode: string;
  ownerName: string;
  phone: string;
  email: string;
  businessName: string;
  city: string;
  region: string;
  pan: string;
  status: string;
  createdAt: string;
}

export default function FranchisesPage() {
  const [items, setItems] = useState<FranchiseItem[]>([]);
  const [partnerApps, setPartnerApps] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState({
    ownerName: '',
    phone: '',
    email: '',
    businessName: '',
    businessType: 'proprietorship',
    city: 'Jaipur',
    region: 'Rajasthan',
    pan: '',
    gstNumber: '',
  });

  const loadFranchises = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      const [res, appsRes] = await Promise.all([
        apiFetch<{ items: FranchiseItem[] }>(`/franchises?${params.toString()}`),
        apiFetch<{ items: any[] }>('/franchises/partner-applications').catch(() => ({ items: [] })),
      ]);
      setItems(res.items);
      setPartnerApps(appsRes.items || []);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadFranchises();
  }, [loadFranchises]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      await apiFetch('/franchises', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowAdd(false);
      setForm({
        ownerName: '',
        phone: '',
        email: '',
        businessName: '',
        businessType: 'proprietorship',
        city: 'Jaipur',
        region: 'Rajasthan',
        pan: '',
        gstNumber: '',
      });
      loadFranchises();
    } catch (err) {
      setFormError(
        err instanceof ApiError
          ? err.fieldErrors?.[0]?.message || err.message
          : 'Failed to create franchise'
      );
    }
  }

  async function handlePartnerAppDecision(id: string, action: 'approve' | 'reject') {
    let reason: string | undefined;
    if (action === 'reject') {
      const r = window.prompt('Enter rejection reason:');
      if (!r || r.trim().length < 3) return;
      reason = r.trim();
    }
    await apiFetch(`/franchises/partner-applications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ action, reason }),
    });
    loadFranchises();
  }

  return (
    <AdminShell
      title="Franchises & Stores"
      actions={
        <button
          onClick={() => setShowAdd(true)}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-espresso-600 hover:bg-espresso-700 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Add Franchise
        </button>
      }
    >
      {partnerApps.filter((a) => a.status === 'pending').length > 0 && (
        <div className="mb-4 bg-white rounded-xl border border-amber-300 p-4 space-y-3">
          <h2 className="text-sm font-bold text-espresso-900">
            Pending Partner Signup Applications ({partnerApps.filter((a) => a.status === 'pending').length})
          </h2>
          <div className="divide-y divide-espresso-100">
            {partnerApps
              .filter((a) => a.status === 'pending')
              .map((app) => (
                <div key={app._id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <div>
                    <p className="font-semibold">
                      {app.name} — {app.applicationDetails?.businessName || 'New Store'}
                    </p>
                    <p className="text-xs text-espresso-500">
                      {app.phone} · {app.applicationDetails?.city} · {app.applicationDetails?.address}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handlePartnerAppDecision(app._id, 'approve')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => handlePartnerAppDecision(app._id, 'reject')}
                      className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
      <div className="bg-white rounded-xl border border-espresso-200 overflow-hidden">
        <div className="p-4 border-b border-espresso-200 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-espresso-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search owner, business, code, phone..."
              className="w-full min-h-[44px] pl-9 pr-3 py-2 text-base sm:text-sm border border-espresso-200 rounded-lg"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[44px] text-base sm:text-sm border border-espresso-200 rounded-lg px-3 py-2 bg-white"
          >
            <option value="">All Statuses</option>
            <option value="lead">Lead</option>
            <option value="kyc_in_review">KYC in review</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading franchises...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No franchises found. Click &ldquo;Add Franchise&rdquo; to onboard a partner.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left whitespace-nowrap">
              <thead className="bg-espresso-50 text-espresso-700 border-b border-espresso-200">
                <tr>
                  <th className="sticky left-0 bg-espresso-50 z-10 px-4 py-3 font-medium">Code</th>
                  <th className="px-4 py-3 font-medium">Owner & Business</th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">City / Region</th>
                  <th className="px-4 py-3 font-medium">PAN</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-espresso-100">
                {items.map((f) => (
                  <tr key={f._id} className="hover:bg-espresso-50/50">
                    <td className="sticky left-0 bg-white z-10 px-4 py-3 font-mono text-xs font-semibold text-espresso-900">
                      {f.franchiseCode}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{f.ownerName}</div>
                      <div className="text-xs text-slate-500">{f.businessName}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{f.phone}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {f.city}, {f.region}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{f.pan}</td>
                    <td className="px-4 py-3">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 uppercase">
                        {f.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatISTDateTime(f.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Franchise Modal (Bottom sheet on mobile, centered on sm+) */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full sm:max-w-lg p-5 sm:p-6 shadow-xl max-h-[90dvh] overflow-y-auto">
            <h2 className="text-lg font-semibold text-espresso-900 mb-4">Onboard New Franchise</h2>
            {formError && (
              <div className="mb-3 p-2.5 rounded-lg bg-rose-50 text-rose-700 text-xs border border-rose-200">
                {formError}
              </div>
            )}
            <form onSubmit={handleCreate} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-base sm:text-sm">
              <input
                required
                placeholder="Owner Full Name"
                value={form.ownerName}
                onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                className="sm:col-span-2 min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg"
              />
              <input
                required
                placeholder="10-digit Phone"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg"
              />
              <input
                required
                placeholder="Business Name"
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg"
              />
              <select
                value={form.businessType}
                onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg bg-white"
              >
                <option value="proprietorship">Proprietorship</option>
                <option value="partnership">Partnership</option>
                <option value="company">Company</option>
              </select>
              <input
                required
                placeholder="City"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg"
              />
              <input
                required
                placeholder="Region / State"
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
                className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg"
              />
              <input
                required
                placeholder="PAN (e.g. ABCDE1234F)"
                value={form.pan}
                onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg font-mono"
              />
              <input
                placeholder="GSTIN (optional)"
                value={form.gstNumber}
                onChange={(e) => setForm({ ...form, gstNumber: e.target.value.toUpperCase() })}
                className="min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg font-mono"
              />
              <div className="sm:col-span-2 flex flex-col-reverse sm:flex-row justify-end gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-espresso-200 text-espresso-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-lg bg-espresso-600 text-white font-medium"
                >
                  Save Lead
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
