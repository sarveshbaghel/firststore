'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { formatINR } from '@firststore/shared';
import {
  Clock,
  MapPin,
  Search,
  ShoppingCart,
  User,
  ChevronDown,
  WifiOff,
  X,
  LocateFixed,
} from 'lucide-react';
import { useCustomer } from '@/lib/customer-context';
import { OtpLoginModal } from '@/components/OtpLoginModal';

const PRESET_LOCATIONS = [
  { label: 'Malviya Nagar, Jaipur (Serviceable)', lat: 26.8549, lng: 75.8189 },
  { label: 'Vijay Nagar, Indore (Serviceable)', lat: 22.7533, lng: 75.8937 },
  { label: 'Adajan, Surat (Serviceable)', lat: 21.1959, lng: 72.7933 },
  { label: 'Remote Pin (Outside Service Area)', lat: 28.1, lng: 77.9 },
];

export function CustomerShell({
  children,
}: {
  children: React.ReactNode;
  hideCartBar?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    lang,
    setLang,
    t,
    store,
    locationLabel,
    locating,
    locationError,
    checkServiceability,
    requestLiveLocation,
    customer,
    cart,
    isOnline,
    toast,
  } = useCustomer();

  const [searchInput, setSearchInput] = useState('');
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [showLogin, setShowLogin] = useState(false);

  const totalQty = cart.reduce((sum, i) => sum + i.qty, 0);
  const totalAmount = cart.reduce((sum, i) => sum + i.sellingPrice * i.qty, 0);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchInput.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  }

  return (
    <div className="min-h-screen bg-background text-text-primary flex flex-col">
      {!isOnline && (
        <div className="bg-text-primary text-white text-xs px-6 py-2 flex items-center justify-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t.offlineBanner}</span>
        </div>
      )}

      {/* Sticky Desktop Top Navbar */}
      <header className="sticky top-0 z-40 bg-surface border-b border-border shadow-sm">
        <div className="max-w-[1380px] mx-auto px-8 h-20 flex items-center justify-between gap-6">
          {/* Left: Logo + Location/Delivery Selector */}
          <div className="flex items-center gap-6 shrink-0">
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-white font-extrabold text-lg shadow-sm">
                FS
              </div>
              <span className="text-xl font-extrabold tracking-tight text-text-primary">
                FirstStore
              </span>
            </Link>

            <div className="h-8 w-px bg-border" />

            <button
              onClick={() => setShowLocationModal(true)}
              className="text-left group flex flex-col"
            >
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-primary">
                <Clock className="w-3.5 h-3.5" />
                <span>
                  {store?.status === 'busy'
                    ? `${t.busyPrefix} ${store.etaMins} ${t.minutes}`
                    : `${t.deliveryIn} ${store?.etaMins ?? 12} ${t.minutes}`}
                </span>
              </div>
              <div className="flex items-center gap-1 text-sm font-semibold text-text-primary group-hover:text-primary transition-colors">
                <MapPin className="w-4 h-4 text-primary shrink-0" />
                <span className="max-w-[200px] truncate">
                  {locationLabel}
                </span>
                <ChevronDown className="w-4 h-4 text-text-secondary shrink-0" />
              </div>
            </button>
          </div>

          {/* Center: Wide Search Bar */}
          <form onSubmit={handleSearchSubmit} className="flex-1 max-w-xl">
            <div className="relative">
              <Search className="w-4 h-4 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search for milk, bread, eggs..."
                className="w-full pl-10 pr-4 py-2.5 bg-surface border border-border rounded-xl text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary"
              />
            </div>
          </form>

          {/* Right: Navigation Links + Language + Cart */}
          <nav className="flex items-center gap-5 shrink-0">
            <Link
              href="/categories"
              className={`text-sm font-semibold transition-colors ${
                pathname.startsWith('/categories')
                  ? 'text-primary'
                  : 'text-text-primary hover:text-primary'
              }`}
            >
              {t.categories}
            </Link>
            <Link
              href="/orders"
              className={`text-sm font-semibold transition-colors ${
                pathname.startsWith('/orders')
                  ? 'text-primary'
                  : 'text-text-primary hover:text-primary'
              }`}
            >
              {t.orders}
            </Link>
            {customer ? (
              <Link
                href="/account"
                className={`text-sm font-semibold flex items-center gap-1.5 transition-colors ${
                  pathname.startsWith('/account')
                    ? 'text-primary'
                    : 'text-text-primary hover:text-primary'
                }`}
              >
                <User className="w-4 h-4" />
                <span>{t.account}</span>
              </Link>
            ) : (
              <button
                onClick={() => setShowLogin(true)}
                className="text-sm font-semibold text-text-primary hover:text-primary flex items-center gap-1.5"
              >
                <User className="w-4 h-4" />
                <span>Login</span>
              </button>
            )}

            <button
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-bold text-text-primary hover:border-primary"
            >
              {lang === 'en' ? 'हिंदी' : 'EN'}
            </button>

            <Link
              href="/cart"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold shadow-sm transition-colors"
            >
              <ShoppingCart className="w-4 h-4" />
              {totalQty > 0 ? (
                <span>
                  {totalQty} {totalQty === 1 ? t.item : t.items} · {formatINR(totalAmount)}
                </span>
              ) : (
                <span>Cart</span>
              )}
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Centered Desktop Container */}
      <main className="flex-1 w-full max-w-[1380px] mx-auto px-8 py-8">{children}</main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-8 right-8 z-50 bg-text-primary text-white text-sm font-medium px-5 py-3 rounded-xl shadow-lg">
          {toast}
        </div>
      )}

      {/* Simple Desktop Footer */}
      <footer className="bg-surface border-t border-border mt-12">
        <div className="max-w-[1380px] mx-auto px-8 py-8 flex items-center justify-between text-sm text-text-secondary">
          <div className="flex items-center gap-2">
            <span className="font-bold text-text-primary">FirstStore</span>
            <span>· 10–15 minute franchise quick-commerce</span>
          </div>
          <div className="flex items-center gap-6">
            <Link href="/" className="hover:text-primary">
              Home
            </Link>
            <Link href="/categories" className="hover:text-primary">
              Categories
            </Link>
            <Link href="/orders" className="hover:text-primary">
              Orders
            </Link>
            <Link href="/account" className="hover:text-primary">
              Account
            </Link>
          </div>
        </div>
      </footer>

      {/* Location Selector Modal */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-surface w-full max-w-md rounded-2xl p-6 shadow-xl border border-border space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Select Delivery Location</h3>
              <button
                onClick={() => setShowLocationModal(false)}
                className="p-1 rounded-lg hover:bg-background"
              >
                <X className="w-5 h-5 text-text-secondary" />
              </button>
            </div>

            <button
              onClick={async () => {
                const ok = await requestLiveLocation();
                if (ok) setShowLocationModal(false);
              }}
              disabled={locating}
              className="w-full p-3.5 rounded-xl bg-primary hover:bg-primary-dark disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <LocateFixed className={`w-4 h-4 ${locating ? 'animate-spin' : ''}`} />
              <span>{locating ? 'Fetching your live location...' : 'Use Current Live Location'}</span>
            </button>

            {locationError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                {locationError}
              </div>
            )}

            <div className="text-xs font-bold uppercase tracking-wider text-text-secondary pt-1">
              Or choose an area
            </div>

            {PRESET_LOCATIONS.map((loc) => (
              <button
                key={loc.label}
                onClick={async () => {
                  await checkServiceability(loc.lat, loc.lng, loc.label);
                  setShowLocationModal(false);
                }}
                className="w-full text-left p-3.5 rounded-xl border border-border hover:border-primary hover:bg-brand-50 text-sm font-medium text-text-primary flex items-center gap-2.5 transition-colors"
              >
                <MapPin className="w-4 h-4 text-primary shrink-0" />
                <span>{loc.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <OtpLoginModal open={showLogin} onClose={() => setShowLogin(false)} />
    </div>
  );
}
