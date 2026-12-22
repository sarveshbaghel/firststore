'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BellRing,
  Boxes,
  ClipboardList,
  IndianRupee,
  LogOut,
  Menu,
  Power,
  Settings,
  Store,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { StoreStatus, usePartner } from '../lib/partner-context';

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

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [statusError, setStatusError] = useState('');
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState<'out_of_stock' | 'too_busy' | 'closing'>('out_of_stock');
  const [alertBusy, setAlertBusy] = useState(false);

  if (['/login', '/signup', '/status'].includes(pathname)) {
    return <>{children}</>;
  }

  if (loading || !staff) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-background">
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
    { href: '/', label: 'Orders', icon: ClipboardList, visible: true },
    { href: '/inventory', label: 'Inventory', icon: Boxes, visible: true },
    { href: '/earnings', label: 'Earnings', icon: IndianRupee, visible: canViewEarnings },
    { href: '/staff', label: 'Staff & Score', icon: Users, visible: canManageStaff },
    { href: '/settings', label: 'Settings', icon: Settings, visible: canManageStore },
  ].filter((n) => n.visible);

  const handleStatusChange = async (nextStatus: StoreStatus) => {
    setStatusError('');
    try {
      await updateStoreStatus(nextStatus, nextStatus === 'busy' ? 10 : 0);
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

  return (
    <div className="min-h-dvh flex flex-col bg-background text-text-primary">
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

      <header className="sticky top-0 z-30 bg-surface border-b border-border shadow-sm">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="md:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-border hover:bg-background"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link href="/" className="flex items-center gap-2 shrink-0">
              <span className="h-9 w-9 rounded-lg bg-primary text-white font-bold flex items-center justify-center text-sm">
                FS
              </span>
              <div className="hidden sm:block">
                <p className="text-sm font-bold leading-tight text-text-primary">FirstStore Partner</p>
                <p className="text-xs text-text-secondary capitalize">{staff.role.replace('_', ' ')}</p>
              </div>
            </Link>

            {staff.stores.length > 1 ? (
              <select
                value={activeStoreId}
                onChange={(e) => setActiveStoreId(e.target.value)}
                aria-label="Select store"
                className="ml-1 min-h-[44px] max-w-[160px] sm:max-w-[240px] rounded-lg border border-border bg-background px-2.5 text-base sm:text-sm font-semibold text-text-primary truncate"
              >
                {staff.stores.map((s) => (
                  <option key={s._id || s.id} value={s._id || s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : activeStore ? (
              <div className="ml-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-background border border-border min-w-0">
                <Store className="h-4 w-4 text-primary shrink-0" />
                <span className="text-xs sm:text-sm font-semibold truncate max-w-[130px] sm:max-w-[220px]">
                  {activeStore.name}
                </span>
              </div>
            ) : null}
          </div>

          {/* Desktop nav */}
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`min-h-[44px] px-3.5 rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors ${
                    active
                      ? 'bg-primary text-white'
                      : 'text-text-secondary hover:bg-background hover:text-text-primary'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Status & Shift controls */}
          <div className="flex items-center gap-2 shrink-0">
            {activeStore && (
              <div className="hidden lg:flex items-center rounded-lg border border-border p-1 bg-background">
                {(['open', 'busy', 'closed'] as StoreStatus[]).map((st) => {
                  const isCurrent = activeStore.status === st;
                  const activeCls =
                    st === 'open'
                      ? 'bg-primary text-white'
                      : st === 'busy'
                      ? 'bg-accent text-text-primary'
                      : 'bg-red-600 text-white';
                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={!canManageStore}
                      onClick={() => handleStatusChange(st)}
                      className={`min-h-[36px] px-3 rounded-md text-xs font-bold capitalize transition ${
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
              className={`min-h-[44px] px-3 rounded-lg text-xs sm:text-sm font-semibold flex items-center gap-1.5 border transition ${
                staff.onDuty
                  ? 'bg-emerald-50 border-primary text-primary'
                  : 'bg-gray-100 border-border text-text-secondary'
              }`}
            >
              <Power className="h-4 w-4" />
              <span className="hidden sm:inline">{staff.onDuty ? 'On Shift' : 'Off Shift'}</span>
            </button>

            <button
              type="button"
              onClick={logout}
              aria-label="Log out"
              className="hidden md:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-border text-text-secondary hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile off-canvas drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-surface h-full p-4 flex flex-col justify-between shadow-xl">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <p className="font-bold text-text-primary">{staff.name}</p>
                  <p className="text-xs text-text-secondary capitalize">
                    {staff.role.replace('_', ' ')} • {staff.phone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg hover:bg-background"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {activeStore && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold uppercase text-text-secondary">Store Status</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['open', 'busy', 'closed'] as StoreStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={!canManageStore}
                        onClick={() => handleStatusChange(st)}
                        className={`min-h-[44px] rounded-lg text-xs font-bold capitalize border ${
                          activeStore.status === st
                            ? 'bg-primary text-white border-primary'
                            : 'bg-background text-text-primary border-border'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <nav className="space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`min-h-[44px] px-3 rounded-lg text-sm font-semibold flex items-center gap-2.5 ${
                        active ? 'bg-primary text-white' : 'text-text-primary hover:bg-background'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <button
              type="button"
              onClick={logout}
              className="min-h-[44px] w-full rounded-lg border border-red-200 bg-red-50 text-red-700 font-semibold text-sm flex items-center justify-center gap-2"
            >
              <LogOut className="h-4 w-4" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 py-4 sm:py-6 pb-20 md:pb-8">
        {children}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-border grid grid-flow-col auto-cols-fr">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
                active ? 'text-primary' : 'text-text-secondary'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Real-time 60s New Order Alert Modal */}
      {incomingOrder && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-surface rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl border border-border space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 text-primary">
                <span className="h-10 w-10 rounded-full bg-emerald-100 flex items-center justify-center animate-pulse">
                  <BellRing className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-text-primary">New Order Received!</h3>
                  <p className="text-xs text-text-secondary">{incomingOrder.orderNumber}</p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-accent text-text-primary text-sm font-bold">
                {alertSecondsLeft}s
              </span>
            </div>

            <div className="rounded-xl bg-background border border-border p-3 text-sm space-y-1">
              <p className="font-semibold">
                {incomingOrder.items?.length || 0} items • ₹{incomingOrder.total ?? 0}
              </p>
              <p className="text-xs text-text-secondary">
                Customer: {incomingOrder.customerName} • Payment: {incomingOrder.paymentMethod?.toUpperCase()}
              </p>
            </div>

            {rejectMode ? (
              <div className="space-y-3">
                <label className="block text-xs font-semibold text-text-secondary">
                  Select rejection reason
                </label>
                <select
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value as any)}
                  className="w-full min-h-[44px] rounded-lg border border-border px-3 text-base sm:text-sm bg-surface"
                >
                  <option value="out_of_stock">Items out of stock</option>
                  <option value="too_busy">Store too busy</option>
                  <option value="closing">Store closing soon</option>
                </select>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectMode(false)}
                    className="flex-1 min-h-[44px] rounded-lg border border-border font-semibold text-sm"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={alertBusy}
                    onClick={handleRejectAlert}
                    className="flex-1 min-h-[44px] rounded-lg bg-red-600 text-white font-semibold text-sm"
                  >
                    Confirm Reject
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={alertBusy}
                  onClick={() => setRejectMode(true)}
                  className="flex-1 min-h-[44px] rounded-lg border border-red-300 text-red-700 font-semibold text-sm hover:bg-red-50"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={alertBusy}
                  onClick={handleAcceptAlert}
                  className="flex-[2] min-h-[44px] rounded-lg bg-primary hover:bg-primary-dark text-white font-bold text-sm"
                >
                  {alertBusy ? 'Accepting...' : 'Accept & Start Picking'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
