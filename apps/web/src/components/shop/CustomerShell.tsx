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
  Menu,
} from 'lucide-react';
import { useCustomer } from '@/lib/shop/customer-context';
import { OtpLoginModal } from '@/components/shop/OtpLoginModal';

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const totalQty = cart.reduce((sum, i) => sum + i.qty, 0);
  const totalAmount = cart.reduce((sum, i) => sum + i.sellingPrice * i.qty, 0);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchInput.trim();
    router.push(q ? `/shop/search?q=${encodeURIComponent(q)}` : '/shop/search');
  }

  return (
    <div className="min-h-dvh bg-background text-text-primary flex flex-col overflow-x-clip">
      {!isOnline && (
        <div className="bg-text-primary text-white text-xs px-4 py-2 flex items-center justify-center gap-2 text-center">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t.offlineBanner}</span>
        </div>
      )}

      {/* Sticky Responsive Navbar */}
      <header className="sticky top-0 z-40 bg-surface border-b border-border shadow-sm">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-2.5 lg:py-0 lg:h-20 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2.5 lg:gap-6">
          {/* Left: Hamburger (mobile) + Logo + Location */}
          <div className="flex items-center gap-2 sm:gap-4 min-w-0 flex-1 lg:flex-none">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border text-text-primary hover:bg-background"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <Link href="/shop" className="flex items-center gap-2 shrink-0 min-h-[44px]">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-primary flex items-center justify-center text-white font-extrabold text-base sm:text-lg shadow-sm">
                FS
              </div>
              <span className="text-lg sm:text-xl font-extrabold tracking-tight text-text-primary hidden sm:inline">
                FirstStore
              </span>
            </Link>

            <div className="hidden sm:block h-8 w-px bg-border shrink-0" />

            <button
              onClick={() => setShowLocationModal(true)}
              className="text-left group flex flex-col min-w-0 min-h-[44px] justify-center"
            >
              <div className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-bold text-primary truncate">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {store?.status === 'busy'
                    ? `${t.busyPrefix} ${store.etaMins} ${t.minutes}`
                    : `${t.deliveryIn} ${store?.etaMins ?? 12} ${t.minutes}`}
                </span>
              </div>
              <div className="flex items-center gap-1 text-xs sm:text-sm font-semibold text-text-primary group-hover:text-primary transition-colors min-w-0">
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary shrink-0" />
                <span className="max-w-[130px] sm:max-w-[200px] truncate">{locationLabel}</span>
                <ChevronDown className="w-4 h-4 text-text-secondary shrink-0" />
              </div>
            </button>
          </div>

          {/* Mobile/Tablet Right Quick Actions (Profile & Cart stay reachable) */}
          <div className="flex lg:hidden items-center gap-2 shrink-0">
            {customer ? (
              <Link
                href="/shop/account"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-border text-text-primary"
                aria-label={t.account}
              >
                <User className="w-5 h-5" />
              </Link>
            ) : (
              <button
                onClick={() => setShowLogin(true)}
                className="min-w-[44px] min-h-[44px] px-2.5 flex items-center justify-center rounded-xl border border-border text-xs font-bold text-text-primary"
                aria-label="Login"
              >
                <User className="w-4 h-4" />
              </button>
            )}
            <Link
              href="/shop/cart"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl bg-primary hover:bg-primary-dark text-white text-xs font-bold shadow-sm"
              aria-label="Cart"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>{totalQty > 0 ? totalQty : 'Cart'}</span>
            </Link>
          </div>

          {/* Search Bar: full-width second row on mobile/tablet, centered on desktop */}
          <form onSubmit={handleSearchSubmit} className="w-full lg:w-auto lg:flex-1 lg:max-w-xl order-last lg:order-none">
            <div className="relative">
              <Search className="w-4 h-4 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search for milk, bread, eggs..."
                className="w-full pl-10 pr-4 py-2.5 bg-surface border border-border rounded-xl text-base sm:text-sm text-text-primary placeholder:text-text-secondary focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary min-h-[44px]"
              />
            </div>
          </form>

          {/* Desktop Right Nav */}
          <nav className="hidden lg:flex items-center gap-5 shrink-0">
            <Link
              href="/shop/categories"
              className={`text-sm font-semibold py-2 transition-colors ${
                pathname.startsWith('/shop/categories')
                  ? 'text-primary'
                  : 'text-text-primary hover:text-primary'
              }`}
            >
              {t.categories}
            </Link>
            <Link
              href="/shop/orders"
              className={`text-sm font-semibold py-2 transition-colors ${
                pathname.startsWith('/shop/orders')
                  ? 'text-primary'
                  : 'text-text-primary hover:text-primary'
              }`}
            >
              {t.orders}
            </Link>
            {customer ? (
              <Link
                href="/shop/account"
                className={`text-sm font-semibold py-2 flex items-center gap-1.5 transition-colors ${
                  pathname.startsWith('/shop/account')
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
                className="text-sm font-semibold py-2 text-text-primary hover:text-primary flex items-center gap-1.5"
              >
                <User className="w-4 h-4" />
                <span>Login</span>
              </button>
            )}

            <button
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="px-3 min-h-[44px] rounded-xl border border-border bg-background text-xs font-bold text-text-primary hover:border-primary"
            >
              {lang === 'en' ? 'हिंदी' : 'EN'}
            </button>

            <Link
              href="/shop/cart"
              className="inline-flex items-center gap-2 px-4 min-h-[44px] rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold shadow-sm transition-colors"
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

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-surface h-full p-5 flex flex-col justify-between shadow-xl z-10">
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <span className="font-extrabold text-lg text-text-primary">FirstStore</span>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-background"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex flex-col gap-1">
                {[
                  { href: '/shop', label: t.home },
                  { href: '/shop/categories', label: t.categories },
                  { href: '/shop/orders', label: t.orders },
                  { href: '/shop/cart', label: `Cart (${totalQty})` },
                  { href: '/shop/account', label: t.account },
                ].map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold ${
                      pathname === item.href
                        ? 'bg-brand-50 text-primary'
                        : 'text-text-primary hover:bg-background'
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>

            <div className="space-y-2 border-t border-border pt-4">
              <button
                onClick={() => {
                  setLang(lang === 'en' ? 'hi' : 'en');
                  setMobileMenuOpen(false);
                }}
                className="w-full min-h-[44px] rounded-xl border border-border bg-background text-sm font-bold text-text-primary"
              >
                {lang === 'en' ? 'Switch to हिंदी' : 'Switch to English'}
              </button>
              {!customer && (
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setShowLogin(true);
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-primary text-white text-sm font-bold"
                >
                  Login with Phone OTP
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8">
        {children}
      </main>

      {toast && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-8 sm:bottom-8 z-50 bg-text-primary text-white text-sm font-medium px-5 py-3 rounded-xl shadow-lg text-center sm:text-left">
          {toast}
        </div>
      )}

      {/* Responsive Footer */}
      <footer className="bg-surface border-t border-border mt-8 sm:mt-12">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-text-secondary">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold text-text-primary">FirstStore</span>
            <span>· 10–15 minute franchise quick-commerce</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/shop" className="hover:text-primary py-1">
              Home
            </Link>
            <Link href="/shop/categories" className="hover:text-primary py-1">
              Categories
            </Link>
            <Link href="/shop/orders" className="hover:text-primary py-1">
              Orders
            </Link>
            <Link href="/shop/account" className="hover:text-primary py-1">
              Account
            </Link>
          </div>
        </div>
      </footer>

      {/* Location Selector Modal (bottom sheet on mobile, centered dialog on sm+) */}
      {showLocationModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-surface w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-xl border border-border space-y-3 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-primary">Select Delivery Location</h3>
              <button
                onClick={() => setShowLocationModal(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg hover:bg-background"
                aria-label="Close location modal"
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
              className="w-full min-h-[44px] p-3.5 rounded-xl bg-primary hover:bg-primary-dark disabled:opacity-60 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors shadow-sm"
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
                className="w-full min-h-[44px] text-left p-3.5 rounded-xl border border-border hover:border-primary hover:bg-brand-50 text-sm font-medium text-text-primary flex items-center gap-2.5 transition-colors"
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
