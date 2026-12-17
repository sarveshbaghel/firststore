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
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';

const MODULE_ROUTES: Record<AdminModule, string> = {
  dashboard: '/',
  franchises: '/franchises',
  catalogue: '/catalogue',
  pricing_inventory: '/catalogue?tab=pricing',
  orders: '/orders',
  refunds: '/orders?tab=refunds',
  riders: '/riders',
  payouts: '/payouts',
  promotions: '/promotions',
  reports: '/reports',
  settings: '/settings',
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
  const [cityFilter, setCityFilter] = useState('All Cities');
  const [searchQuery, setSearchQuery] = useState('');

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-brand-50">
        <div className="animate-pulse text-sm text-brand-500 font-medium">
          Loading FirstStore Admin...
        </div>
      </div>
    );
  }

  const visibleModules = ADMIN_MODULES.filter((mod) => hasModuleAccess(user.role, mod));

  return (
    <div className="min-h-screen flex bg-brand-50 text-brand-900">
      {/* Espresso Sidebar (#3E362E) */}
      <aside
        className={`${
          collapsed ? 'w-16' : 'w-64'
        } bg-brand-900 text-brand-100 flex flex-col transition-all duration-200 shrink-0`}
      >
        <div className="h-16 flex items-center justify-between px-4 border-b border-brand-800">
          {!collapsed && (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-brand-600 flex items-center justify-center font-bold text-white shadow-sm">
                FS
              </div>
              <span className="font-semibold tracking-tight text-white">FirstStore</span>
            </div>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-md hover:bg-brand-800 text-brand-300 hover:text-white"
            aria-label="Toggle sidebar"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 py-4 px-2 space-y-1 overflow-y-auto">
          {visibleModules.map((mod) => {
            const Icon = MODULE_ICONS[mod];
            const href = MODULE_ROUTES[mod];
            const base = href.split('?')[0];
            const active = base === '/' ? pathname === '/' : pathname.startsWith(base);

            return (
              <Link
                key={mod}
                href={href}
                title={MODULE_LABELS[mod]}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-brand-200 hover:bg-brand-800 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate">{MODULE_LABELS[mod]}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-brand-800 text-xs text-brand-300">
          {!collapsed && (
            <div className="mb-2">
              <div className="font-medium text-white truncate">{user.name}</div>
              <div className="uppercase tracking-wider text-[10px] text-brand-400">
                {user.role.replace(/_/g, ' ')}
              </div>
            </div>
          )}
          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-brand-800 text-brand-200 hover:text-white"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Log out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-brand-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-brand-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order ID, phone, store code, SKU..."
                className="w-full pl-9 pr-3 py-1.5 text-sm border border-brand-200 rounded-lg bg-brand-50 focus:outline-none focus:ring-2 focus:ring-brand-600"
              />
            </div>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="text-sm border border-brand-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:ring-2 focus:ring-brand-600"
            >
              <option>All Cities</option>
              <option>Jaipur</option>
              <option>Indore</option>
              <option>Surat</option>
            </select>
          </div>

          <button
            className="relative p-2 rounded-lg hover:bg-brand-100 text-brand-700"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-brand-600" />
          </button>
        </header>

        <main className="flex-1 p-6 overflow-y-auto">
          <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-semibold text-brand-900">{title}</h1>
            {actions && <div className="flex items-center gap-3">{actions}</div>}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
