'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BellRing,
  Boxes,
  ClipboardList,
  Headphones,
  IndianRupee,
  LogOut,
  Power,
  Settings,
  Store,
  Users,
  WifiOff,
} from 'lucide-react';
import { StoreStatus, usePartner } from '@/lib/partner/partner-context';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function PartnerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    staff,
    activeStore,
    activeStoreId,
    setActiveStoreId,
    loading,
    isOnline,
    queuedCount,
    incomingOrder,
    alertSecondsLeft,
    dismissIncomingOrder,
    toggleShift,
    updateStoreStatus,
    mutateWithOfflineQueue,
    triggerOrderRefresh,
    logout,
  } = usePartner();

  const [statusError, setStatusError] = useState('');
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState<'out_of_stock' | 'too_busy' | 'closing'>('out_of_stock');
  const [alertBusy, setAlertBusy] = useState(false);

  if (['/partner/login', '/partner/signup', '/partner/status'].includes(pathname)) {
    return <>{children}</>;
  }

  if (loading || !staff) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F2F8F4]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
          <p className="text-sm font-medium text-text-secondary">Loading Partner Workspace...</p>
        </div>
      </div>
    );
  }

  const canManageStore = staff.role === 'owner' || staff.role === 'store_manager';
  const canViewEarnings = staff.role === 'owner' || staff.role === 'store_manager';
  const canManageStaff = staff.role === 'owner' || staff.role === 'store_manager';

  const navItems = [
    { href: '/partner', label: 'Orders', icon: ClipboardList, visible: true },
    { href: '/partner/inventory', label: 'Inventory', icon: Boxes, visible: true },
    { href: '/partner/earnings', label: 'Earnings', icon: IndianRupee, visible: canViewEarnings },
    { href: '/partner/staff', label: 'Staff & Score', icon: Users, visible: canManageStaff },
    { href: '/partner/settings', label: 'Settings', icon: Settings, visible: canManageStore },
  ].filter((n) => n.visible);

  const handleStatusChange = async (nextStatus: StoreStatus) => {
    setStatusError('');
    try {
      await updateStoreStatus(nextStatus, nextStatus === 'busy' ? 15 : undefined);
    } catch (err: any) {
      setStatusError(err?.message || 'Unable to change store status');
    }
  };

  const handleAcceptAlert = async () => {
    if (!incomingOrder) return;
    setAlertBusy(true);
    try {
      await mutateWithOfflineQueue(
        `/v1/partner/orders/${incomingOrder._id || incomingOrder.id}/accept`,
        'POST',
        {},
        `Accept ${incomingOrder.orderNumber}`
      );
      dismissIncomingOrder();
      triggerOrderRefresh();
    } finally {
      setAlertBusy(false);
    }
  };

  const handleRejectAlert = async () => {
    if (!incomingOrder) return;
    setAlertBusy(true);
    try {
      await mutateWithOfflineQueue(
        `/v1/partner/orders/${incomingOrder._id || incomingOrder.id}/reject`,
        'POST',
        { reason: rejectReason },
        `Reject ${incomingOrder.orderNumber}`
      );
      setRejectMode(false);
      dismissIncomingOrder();
      triggerOrderRefresh();
    } finally {
      setAlertBusy(false);
    }
  };

  const firstName = staff.name?.split(' ')[0] || 'Partner';

  return (
    <div className="min-h-dvh flex bg-[#F2F8F4] text-text-primary">
      {/* Desktop Left Sidebar matching Rider theme */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between bg-white border-r border-[#E5EFE7] p-5 sticky top-0 h-dvh">
        <div className="space-y-6">
          <Link href="/partner" className="inline-flex items-center gap-2 px-2">
            <svg
              viewBox="0 0 32 32"
              className="h-7 w-7 text-[#1F7A4D] shrink-0"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M15.6 26.2C9.2 25.4 4.8 20.1 4.8 13.4c0-3.2 1.1-6.2 3.1-8.5 3.6 1.5 6.4 4.5 7.7 8.4V26.2Z" />
              <path
                d="M17.4 26.2V15.3c1.2-3.6 3.9-6.4 7.4-7.9 1.6 2.1 2.4 4.7 2.4 7.4 0 5.9-4.1 10.6-9.8 11.4Z"
                opacity="0.82"
              />
            </svg>
            <span className="text-xl font-extrabold tracking-tight text-[#165B39]">FirstStore</span>
          </Link>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#E6F4EB] text-[#1F7A4D]'
                      : 'text-[#4B5563] hover:bg-[#F5FAF7] hover:text-[#1F2937]'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={logout}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 transition-colors mt-2"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>Logout</span>
            </button>
          </nav>
        </div>

        <div className="rounded-2xl bg-[#EDF7F0] border border-[#D8EDE0] p-4 text-center space-y-2">
          <div className="mx-auto h-9 w-9 rounded-full bg-white flex items-center justify-center text-[#1F7A4D] shadow-sm">
            <Headphones className="h-4 w-4" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#132A1C]">Store Support</p>
            <p className="text-[11px] text-[#4B5563] mt-0.5 capitalize">
              Role: {staff.role.replace('_', ' ')}
            </p>
          </div>
          {canManageStore && (
            <Link
              href="/partner/settings"
              className="inline-flex w-full items-center justify-center rounded-xl bg-white border border-[#D1E7D8] py-1.5 text-xs font-bold text-[#1F7A4D] hover:bg-[#F7FCF9]"
            >
              Store Settings
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className="flex-1 flex flex-col min-w-0"
        style={{
          background: 'linear-gradient(135deg, #F3F8F4 0%, #EEF6F0 55%, #DCEEE1 100%)',
        }}
      >
        {!isOnline && (
          <div className="bg-amber-600 text-white text-xs sm:text-sm px-4 py-2 flex items-center justify-center gap-2 font-medium">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>
              Offline mode — actions are queued ({queuedCount} pending) and will sync automatically.
            </span>
          </div>
        )}

        {statusError && (
          <div className="bg-red-600 text-white text-xs sm:text-sm px-4 py-2 flex items-center justify-between gap-3">
            <span>{statusError}</span>
            <button
              type="button"
              onClick={() => setStatusError('')}
              className="min-h-[36px] px-2 font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Top Greeting Header */}
        <header className="px-4 sm:px-7 pt-5 pb-3">
          <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-11 w-11 rounded-full bg-[#1F7A4D] text-white flex items-center justify-center font-extrabold text-base shadow-sm shrink-0">
                {firstName.slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-[#132A1C] truncate">
                  {getGreeting()}, {firstName}!
                </h1>
                <div className="flex items-center gap-2 text-xs text-[#4B5563]">
                  <Store className="h-3.5 w-3.5 text-[#1F7A4D] shrink-0" />
                  {staff.stores.length > 1 ? (
                    <select
                      value={activeStoreId}
                      onChange={(e) => setActiveStoreId(e.target.value)}
                      aria-label="Select store"
                      className="rounded-lg border border-[#D1E7D8] bg-white px-2 py-0.5 text-xs font-semibold text-[#132A1C]"
                    >
                      {staff.stores.map((s) => (
                        <option key={s._id || s.id} value={s._id || s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="font-semibold truncate max-w-[200px]">
                      {activeStore?.name || 'Partner Store'}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeStore && (
                <div className="hidden sm:flex items-center rounded-full border border-[#DCEAE0] p-1 bg-white shadow-sm">
                  {(['open', 'busy', 'closed'] as StoreStatus[]).map((st) => {
                    const isCurrent = activeStore.status === st;
                    const activeCls =
                      st === 'open'
                        ? 'bg-[#1F7A4D] text-white'
                        : st === 'busy'
                        ? 'bg-accent text-text-primary'
                        : 'bg-red-600 text-white';
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={!canManageStore}
                        onClick={() => handleStatusChange(st)}
                        className={`min-h-[32px] px-3 rounded-full text-xs font-bold capitalize transition ${
                          isCurrent ? activeCls : 'text-text-secondary hover:text-text-primary'
                        } disabled:opacity-60`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={toggleShift}
                className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold flex items-center gap-1.5 border shadow-sm transition ${
                  staff.onDuty
                    ? 'bg-white border-[#1F7A4D] text-[#1F7A4D]'
                    : 'bg-white border-[#DCEAE0] text-text-secondary'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
                <span>{staff.onDuty ? 'On Shift' : 'Off Shift'}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-7 py-3 pb-24 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E5EFE7]">
        <div
          className="grid"
          style={{ gridTemplateColumns: `repeat(${Math.min(navItems.length, 5)}, minmax(0, 1fr))` }}
        >
          {navItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                  active ? 'text-[#1F7A4D]' : 'text-text-secondary'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-full px-1">{item.label.split(' ')[0]}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Incoming New Order Full-Screen Alert */}
      {incomingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-surface border border-border p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-primary">
                <span className="h-10 w-10 rounded-full bg-emerald-100 flex items-center justify-center animate-pulse">
                  <BellRing className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider">New Incoming Order</p>
                  <h2 className="text-lg font-extrabold text-text-primary">
                    {incomingOrder.orderNumber}
                  </h2>
                </div>
              </div>
              <span className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-amber-100 text-amber-800 font-extrabold text-lg border-2 border-amber-400">
                {alertSecondsLeft}s
              </span>
            </div>

            <div className="rounded-xl bg-background p-4 space-y-1.5 text-sm border border-border">
              <div className="flex justify-between">
                <span className="text-text-secondary">Customer</span>
                <span className="font-semibold">{incomingOrder.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Items</span>
                <span className="font-semibold">{incomingOrder.items?.length ?? 0} items</span>
              </div>
              <div className="flex justify-between">
                <span className="text-text-secondary">Payment</span>
                <span className="font-semibold uppercase">
                  {incomingOrder.paymentMethod || 'online'}
                </span>
              </div>
              <div className="flex justify-between pt-1 border-t border-border">
                <span className="text-text-secondary">Total</span>
                <span className="text-base font-extrabold text-primary">
                  ₹{incomingOrder.total}
                </span>
              </div>
            </div>

            {!rejectMode ? (
              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  disabled={alertBusy}
                  onClick={() => setRejectMode(true)}
                  className="min-h-[48px] rounded-xl border border-red-300 text-red-700 font-bold text-sm hover:bg-red-50 disabled:opacity-50"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={alertBusy}
                  onClick={handleAcceptAlert}
                  className="min-h-[48px] rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm disabled:opacity-50"
                >
                  {alertBusy ? 'Accepting...' : 'Accept Order'}
                </button>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                <label className="block text-xs font-bold text-text-secondary uppercase">
                  Reason for rejecting
                </label>
                <select
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value as any)}
                  className="w-full min-h-[44px] rounded-xl border border-border bg-background px-3 text-base sm:text-sm font-medium"
                >
                  <option value="out_of_stock">Out of stock</option>
                  <option value="too_busy">Store too busy</option>
                  <option value="closing">Closing soon</option>
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRejectMode(false)}
                    className="min-h-[44px] rounded-xl border border-border text-sm font-semibold"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={alertBusy}
                    onClick={handleRejectAlert}
                    className="min-h-[44px] rounded-xl bg-red-600 text-white text-sm font-bold disabled:opacity-50"
                  >
                    Confirm Reject
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
