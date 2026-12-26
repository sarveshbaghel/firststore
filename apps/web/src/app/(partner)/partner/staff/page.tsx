'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Award, Lock, UserPlus, Users } from 'lucide-react';
import { partnerFetch } from '@/lib/partner/api';
import { usePartner } from '@/lib/partner/partner-context';

export default function PartnerStaffPage() {
  const { activeStoreId, staff, summary } = usePartner();

  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<'picker' | 'store_manager'>('picker');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);

  const loadStaff = useCallback(async () => {
    if (!activeStoreId || !staff || staff.role === 'picker') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await partnerFetch<{ items: any[] }>(`/v1/partner/stores/${activeStoreId}/staff`);
      setMembers(res.items || []);
    } catch (err: any) {
      setError(err?.message || 'Unable to load store staff');
    } finally {
      setLoading(false);
    }
  }, [activeStoreId, staff?.role]);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  if (staff?.role === 'picker') {
    return (
      <div className="bg-surface rounded-2xl border border-border p-10 text-center space-y-2">
        <Lock className="h-10 w-10 text-text-secondary mx-auto" />
        <h1 className="text-lg font-bold text-text-primary">Access Restricted</h1>
        <p className="text-sm text-text-secondary">
          Staff management and store scorecard are only accessible to Store Managers and Franchise Owners.
        </p>
      </div>
    );
  }

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMsg('');
    setBusy(true);
    try {
      await partnerFetch(`/v1/partner/stores/${activeStoreId}/staff`, {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), phone: phone.trim(), role, pin: pin.trim() }),
      });
      setName('');
      setPhone('');
      setPin('');
      setMsg('Staff member added.');
      await loadStaff();
    } catch (err: any) {
      setError(err?.message || 'Failed to add staff');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (staffId: string) => {
    setError('');
    try {
      await partnerFetch(`/v1/partner/staff/${staffId}/toggle`, { method: 'PATCH' });
      await loadStaff();
    } catch (err: any) {
      setError(err?.message || 'Failed to update staff status');
    }
  };

  const totalOrders = summary?.todayCount || 0;
  const fillRate =
    totalOrders > 0
      ? Math.max(0, Math.round(((totalOrders - (summary?.cancelled || 0)) / totalOrders) * 100))
      : 100;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-text-primary">Staff & Store Scorecard</h1>
        <p className="text-xs text-text-secondary">
          Manage store pickers and managers, and track daily fulfilment SLA.
        </p>
      </div>

      {/* Store Scorecard */}
      <section className="bg-surface rounded-2xl border border-border p-4 sm:p-5 space-y-3 shadow-sm">
        <div className="flex items-center gap-2">
          <Award className="h-5 w-5 text-primary" />
          <h2 className="text-base font-bold">Store Performance Scorecard</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-background border border-border p-3">
            <p className="text-xs text-text-secondary">Orders Today</p>
            <p className="text-xl font-bold mt-1">{summary?.todayCount ?? 0}</p>
          </div>
          <div className="rounded-xl bg-background border border-border p-3">
            <p className="text-xs text-text-secondary">Fill Rate</p>
            <p className="text-xl font-bold text-primary mt-1">{fillRate}%</p>
          </div>
          <div className="rounded-xl bg-background border border-border p-3">
            <p className="text-xs text-text-secondary">Cancelled Today</p>
            <p className="text-xl font-bold text-red-600 mt-1">{summary?.cancelled ?? 0}</p>
          </div>
          <div className="rounded-xl bg-background border border-border p-3">
            <p className="text-xs text-text-secondary">Low Stock SKUs</p>
            <p className="text-xl font-bold text-amber-700 mt-1">{summary?.lowStockCount ?? 0}</p>
          </div>
        </div>
      </section>

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-medium">
          {msg}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Add Staff Form */}
        <form
          onSubmit={handleAddStaff}
          className="bg-surface rounded-2xl border border-border p-5 space-y-4 shadow-sm h-fit"
        >
          <div className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold">Add Store Staff</h2>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-text-secondary">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Amit Kumar"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-text-secondary">10-Digit Mobile</label>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              placeholder="9600000010"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-text-secondary">Role</label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as any)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm bg-surface"
            >
              <option value="picker">Picker / Packer</option>
              <option value="store_manager">Store Manager</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-semibold text-text-secondary">4-Digit Login PIN</label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              minLength={4}
              required
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="1234"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[44px] rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold"
          >
            {busy ? 'Adding...' : 'Add Staff Member'}
          </button>
        </form>

        {/* Staff List */}
        <div className="lg:col-span-2 bg-surface rounded-2xl border border-border p-5 space-y-3 shadow-sm">
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            <h2 className="text-base font-bold">Assigned Store Team ({members.length})</h2>
          </div>

          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-16 rounded-xl bg-background animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-border">
              {members.map((m) => {
                const mid = m._id || m.id;
                return (
                  <div
                    key={mid}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-sm font-bold text-text-primary">{m.name}</p>
                      <p className="text-xs text-text-secondary capitalize">
                        {String(m.role).replace('_', ' ')} • {m.phone} •{' '}
                        {m.onDuty ? 'On Shift' : 'Off Shift'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          m.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {m.isActive ? 'Active' : 'Inactive'}
                      </span>
                      {m.role !== 'owner' && (
                        <button
                          type="button"
                          onClick={() => handleToggleActive(mid)}
                          className="min-h-[40px] px-3 rounded-lg border border-border text-xs font-semibold hover:bg-background"
                        >
                          {m.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
