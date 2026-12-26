'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ADMIN_MODULES,
  AdminModule,
  hasModuleAccess,
  MODULE_LABELS,
} from '@firststore/shared';
import {
  LayoutDashboard,
  Store,
  Package,
  Tags,
  ShoppingBag,
  RotateCcw,
  Bike,
  Wallet,
  Megaphone,
  BarChart3,
  Settings,
  Bell,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Menu,
  X,
  SlidersHorizontal,
} from 'lucide-react';
import { useAuth } from '@/lib/admin/auth-context';

const MODULE_ROUTES: Record<AdminModule, string> = {
  dashboard: '/admin',
  franchises: '/admin/franchises',
  catalogue: '/admin/catalogue',
  pricing_inventory: '/admin/catalogue?tab=pricing',
  orders: '/admin/orders',
  refunds: '/admin/orders?tab=refunds',
  riders: '/admin/riders',
  payouts: '/admin/payouts',
  promotions: '/admin/promotions',
  reports: '/admin/reports',
  settings: '/admin/settings',
};

const MODULE_ICONS: Record<AdminModule, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  franchises: Store,
  catalogue: Package,
  pricing_inventory: Tags,
  orders: ShoppingBag,
  refunds: RotateCcw,
  riders: Bike,
  payouts: Wallet,
  promotions: Megaphone,
  reports: BarChart3,
  settings: Settings,
};

export function AdminShell({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [cityFilter, setCityFilter] = useState('All Cities');
  const [searchQuery, setSearchQuery] = useState('');

  if (loading || !user) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-espresso-50">
        <div className="animate-pulse text-sm text-espresso-500 font-medium">
          Loading FirstStore Admin...
        </div>
      </div>
    );
  }

  const visibleModules = ADMIN_MODULES.filter((mod) => hasModuleAccess(user.role, mod));

  return (
    <div className="min-h-dvh flex bg-espresso-50 text-espresso-900 overflow-x-hidden">
      {/* Mobile Off-Canvas Drawer (< 640px) */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 sm:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-espresso-900 text-espresso-100 flex flex-col h-full z-10 shadow-xl">
            <div className="h-16 flex items-center justify-between px-4 border-b border-espresso-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-espresso-600 flex items-center justify-center font-bold text-white">
                  FS
                </div>
                <span className="font-semibold tracking-tight text-white">FirstStore</span>
              </div>
              <button
                onClick={() => setMobileDrawerOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-espresso-800 text-espresso-300"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-3 px-2 space-y-1 overflow-y-auto">
              {visibleModules.map((mod) => {
                const Icon = MODULE_ICONS[mod];
                const href = MODULE_ROUTES[mod];
                const base = href.split('?')[0];
                const active = base === '/admin' ? pathname === '/admin' : pathname.startsWith(base);
                return (
                  <Link
                    key={mod}
                    href={href}
                    onClick={() => setMobileDrawerOpen(false)}
                    className={`min-h-[44px] flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-espresso-600 text-white'
                        : 'text-espresso-200 hover:bg-espresso-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{MODULE_LABELS[mod]}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="p-3 border-t border-espresso-800 text-xs text-espresso-300">
              <div className="mb-2">
                <div className="font-medium text-white truncate">{user.name}</div>
                <div className="uppercase tracking-wider text-[10px] text-espresso-400">
                  {user.role.replace(/_/g, ' ')}
                </div>
              </div>
              <button
                onClick={logout}
                className="w-full min-h-[44px] flex items-center gap-2 px-2 py-2 rounded hover:bg-espresso-800 text-espresso-200"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Log out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Tablet Icon Rail (640px-1023px) & Desktop Persistent Sidebar (1024px+) */}
      <aside
        className={`hidden sm:flex flex-col bg-espresso-900 text-espresso-100 transition-all duration-200 shrink-0 ${
          collapsed ? 'w-16' : 'w-16 lg:w-64'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-3 lg:px-4 border-b border-espresso-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-espresso-600 flex items-center justify-center font-bold text-white shrink-0">
              FS
            </div>
            {!collapsed && (
              <span className="hidden lg:inline font-semibold tracking-tight text-white">
                FirstStore
              </span>
            )}
          </div>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex min-w-[36px] min-h-[36px] items-center justify-center rounded-md hover:bg-espresso-800 text-espresso-300 hover:text-white"
            aria-label="Toggle sidebar"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">
          {visibleModules.map((mod) => {
            const Icon = MODULE_ICONS[mod];
            const href = MODULE_ROUTES[mod];
            const base = href.split('?')[0];
            const active = base === '/admin' ? pathname === '/admin' : pathname.startsWith(base);

            return (
              <Link
                key={mod}
                href={href}
                title={MODULE_LABELS[mod]}
                className={`min-h-[44px] flex items-center justify-center lg:justify-start gap-3 px-2 lg:px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-espresso-600 text-white shadow-sm'
                    : 'text-espresso-200 hover:bg-espresso-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && (
                  <span className="hidden lg:inline truncate">{MODULE_LABELS[mod]}</span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-espresso-800 text-xs text-espresso-300">
          {!collapsed && (
            <div className="hidden lg:block mb-2">
              <div className="font-medium text-white truncate">{user.name}</div>
              <div className="uppercase tracking-wider text-[10px] text-espresso-400">
                {user.role.replace(/_/g, ' ')}
              </div>
            </div>
          )}
          <button
            onClick={logout}
            title="Log out"
            className="w-full min-h-[44px] flex items-center justify-center lg:justify-start gap-2 px-2 py-2 rounded hover:bg-espresso-800 text-espresso-200 hover:text-white"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span className="hidden lg:inline">Log out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-espresso-200 px-3 sm:px-6 py-2.5 sm:py-0 sm:h-16 flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <button
              onClick={() => setMobileDrawerOpen(true)}
              className="sm:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-espresso-200 text-espresso-900"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Desktop/Tablet Inline Search & City Filter */}
            <div className="hidden sm:flex items-center gap-3 flex-1 max-w-xl">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-espresso-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search order ID, phone, store code, SKU..."
                  className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-base sm:text-sm border border-espresso-200 rounded-lg bg-espresso-50 focus:outline-none focus:ring-2 focus:ring-espresso-600"
                />
              </div>
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="min-h-[40px] text-base sm:text-sm border border-espresso-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-espresso-600"
              >
                <option>All Cities</option>
                <option>Jaipur</option>
                <option>Indore</option>
                <option>Surat</option>
              </select>
            </div>

            <span className="sm:hidden font-bold text-espresso-900 truncate">FirstStore Admin</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowMobileFilters((v) => !v)}
              className="sm:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg border border-espresso-200 text-espresso-700"
              aria-label="Toggle search and filters"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
            <button
              className="relative min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-espresso-100 text-espresso-700"
              aria-label="Notifications"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-espresso-600" />
            </button>
          </div>

          {/* Mobile Collapsible Search/Filter Bar */}
          {showMobileFilters && (
            <div className="w-full sm:hidden flex flex-col gap-2 pt-2 border-t border-espresso-100">
              <div className="relative">
                <Search className="w-4 h-4 text-espresso-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search order ID, phone, store..."
                  className="w-full min-h-[44px] pl-9 pr-3 py-2 text-base border border-espresso-200 rounded-lg bg-espresso-50"
                />
              </div>
              <select
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
                className="w-full min-h-[44px] text-base border border-espresso-200 rounded-lg px-3 py-2 bg-white"
              >
                <option>All Cities</option>
                <option>Jaipur</option>
                <option>Indore</option>
                <option>Surat</option>
              </select>
            </div>
          )}
        </header>

        <main className="flex-1 p-4 sm:p-6 overflow-y-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 sm:mb-6">
            <h1 className="text-xl sm:text-2xl font-semibold text-espresso-900">{title}</h1>
            {actions && <div className="flex flex-wrap items-center gap-2 sm:gap-3">{actions}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
