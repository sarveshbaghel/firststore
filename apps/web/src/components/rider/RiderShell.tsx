'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Battery,
  Bike,
  Headphones,
  Home,
  IndianRupee,
  LogOut,
  MapPin,
  Package,
  ShieldAlert,
  User,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { useRider, type RiderOfferItem } from '@/lib/rider/rider-context';
import { riderFetch } from '@/lib/rider/api';

function OfferModal({
  offer,
  onAccept,
  onDecline,
}: {
  offer: RiderOfferItem;
  onAccept: () => Promise<void>;
  onDecline: () => Promise<void>;
}) {
  const [secondsLeft, setSecondsLeft] = useState(20);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const update = () => {
      const rem = Math.max(0, Math.ceil((new Date(offer.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [offer.expiresAt]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-surface border border-border p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              New Delivery Offer
            </p>
            <h2 className="text-lg font-extrabold text-text-primary">{offer.orderNumber}</h2>
          </div>
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800 text-lg font-extrabold border-2 border-amber-400">
            {secondsLeft}s
          </span>
        </div>

        <div className="space-y-2 rounded-xl bg-background p-3.5 text-sm border border-border">
          <div className="flex justify-between gap-2">
            <span className="text-text-secondary">Pickup</span>
            <span className="font-bold text-right">{offer.storeName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-text-secondary">Drop Area</span>
            <span className="font-semibold text-right">{offer.dropArea}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-text-secondary">Distance</span>
            <span className="font-semibold">{offer.distanceToStoreKm} km</span>
          </div>
          <div className="flex justify-between gap-2 border-t border-border pt-2">
            <span className="text-text-secondary">Est. Payout</span>
            <span className="text-base font-extrabold text-primary">₹{offer.payoutEstimate}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onDecline().finally(() => setBusy(false));
            }}
            className="min-h-[48px] rounded-xl border border-border font-bold text-sm text-text-primary hover:bg-gray-50 disabled:opacity-50"
          >
            Decline
          </button>
          <button
            type="button"
            disabled={busy || secondsLeft <= 0}
            onClick={async () => {
              setBusy(true);
              await onAccept().finally(() => setBusy(false));
            }}
            className="min-h-[48px] rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm disabled:opacity-50"
          >
            {busy ? 'Accepting...' : 'Accept Order'}
          </button>
        </div>
      </div>
    </div>
  );
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function RiderShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    rider,
    loading,
    isOnlineNet,
    gpsStatus,
    batteryPct,
    lastPosition,
    activeDelivery,
    offers,
    toggleOnline,
    acceptOffer,
    declineOffer,
    logout,
  } = useRider();

  const [statusError, setStatusError] = useState('');
  const [sosHolding, setSosHolding] = useState(false);
  const [sosProgress, setSosProgress] = useState(0);
  const [sosSentMsg, setSosSentMsg] = useState('');
  const sosTimerRef = useRef<NodeJS.Timeout | null>(null);

  if (['/rider/login', '/rider/signup', '/rider/status'].includes(pathname)) {
    return <>{children}</>;
  }

  if (loading || !rider) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#F2F8F4]">
        <div className="h-10 w-10 rounded-full border-4 border-primary border-t-transparent animate-spin" />
      </div>
    );
  }

  const handleToggle = async () => {
    setStatusError('');
    try {
      if (rider.isOnline && activeDelivery?.order) {
        setStatusError('Complete or fail your active delivery before going offline.');
        return;
      }
      await toggleOnline(!rider.isOnline);
    } catch (err: any) {
      setStatusError(err?.message || 'Unable to change availability');
    }
  };

  const startSosHold = () => {
    setSosHolding(true);
    setSosProgress(0);
    const start = Date.now();
    sosTimerRef.current = setInterval(() => {
      const pct = Math.min(100, Math.round(((Date.now() - start) / 2000) * 100));
      setSosProgress(pct);
      if (pct >= 100) {
        if (sosTimerRef.current) clearInterval(sosTimerRef.current);
        setSosHolding(false);
        if ('vibrate' in navigator) navigator.vibrate([300, 100, 300]);
        riderFetch('/v1/rider/sos', {
          method: 'POST',
          body: JSON.stringify({
            location: lastPosition
              ? { lat: lastPosition.lat, lng: lastPosition.lng }
              : { lat: 26.8549, lng: 75.8189 },
            orderId: activeDelivery?.order?._id,
          }),
        })
          .then(() => setSosSentMsg('Admin alerted with your live location.'))
          .catch((e) => setStatusError(e?.message || 'Failed to send SOS'));
      }
    }, 50);
  };

  const cancelSosHold = () => {
    if (sosTimerRef.current) clearInterval(sosTimerRef.current);
    setSosHolding(false);
    setSosProgress(0);
  };

  const sidebarItems = [
    { href: '/rider', label: 'Dashboard', icon: Home },
    { href: '/#active-order', label: 'My Orders', icon: Package },
    { href: '/#live-delivery', label: 'Live Delivery', icon: MapPin },
    { href: '/rider/earnings', label: 'My Earnings', icon: Wallet },
    { href: '/rider/cod', label: 'COD Ledger', icon: IndianRupee },
    { href: '/rider/profile', label: 'My Profile', icon: User },
  ];

  const mobileNavItems = [
    { href: '/rider', label: 'Dashboard', icon: Home },
    { href: '/rider/earnings', label: 'Earnings', icon: Wallet },
    { href: '/rider/cod', label: 'COD Cash', icon: IndianRupee },
    { href: '/rider/profile', label: 'Profile', icon: User },
  ];

  const firstName = rider.name?.split(' ')[0] || 'Rider';

  return (
    <div className="min-h-dvh flex bg-[#F2F8F4] text-text-primary">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between bg-white border-r border-[#E5EFE7] p-5 sticky top-0 h-dvh">
        <div className="space-y-6">
          <Link href="/rider" className="inline-flex items-center gap-2 px-2">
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
            {sidebarItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === '/rider'
                  ? pathname === '/rider'
                  : !item.href.includes('#') && pathname.startsWith(item.href);
              return (
                <Link
                  key={item.label}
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

        {/* Bottom Need Help + Emergency SOS */}
        <div className="space-y-2.5">
          <div className="rounded-2xl bg-[#EDF7F0] border border-[#D8EDE0] p-4 text-center space-y-2">
            <div className="mx-auto h-9 w-9 rounded-full bg-white flex items-center justify-center text-[#1F7A4D] shadow-sm">
              <Headphones className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#132A1C]">Need Help?</p>
              <p className="text-[11px] text-[#4B5563] mt-0.5">
                Our support team is here to help you
              </p>
            </div>
            <Link
              href="/rider/profile"
              className="inline-flex w-full items-center justify-center rounded-xl bg-white border border-[#D1E7D8] py-1.5 text-xs font-bold text-[#1F7A4D] hover:bg-[#F7FCF9]"
            >
              Contact Support
            </Link>
          </div>

          <button
            type="button"
            onMouseDown={startSosHold}
            onMouseUp={cancelSosHold}
            onMouseLeave={cancelSosHold}
            onTouchStart={startSosHold}
            onTouchEnd={cancelSosHold}
            className="relative overflow-hidden w-full min-h-[42px] rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold text-xs flex items-center justify-center gap-1.5 select-none"
          >
            {sosHolding && (
              <span
                className="absolute inset-y-0 left-0 bg-rose-600/25 transition-all"
                style={{ width: `${sosProgress}%` }}
              />
            )}
            <ShieldAlert className="h-3.5 w-3.5 relative z-10" />
            <span className="relative z-10">
              {sosHolding ? `Hold SOS (${sosProgress}%)...` : 'Hold 2s for SOS'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div
        className="flex-1 flex flex-col min-w-0"
        style={{
          background: 'linear-gradient(135deg, #F3F8F4 0%, #EEF6F0 55%, #DCEEE1 100%)',
        }}
      >
        {!isOnlineNet && (
          <div className="bg-amber-600 text-white text-xs px-4 py-2 flex items-center justify-center gap-2 font-semibold">
            <WifiOff className="h-4 w-4 shrink-0" />
            <span>Offline — GPS pings queued and will sync when reconnected.</span>
          </div>
        )}

        {statusError && (
          <div className="bg-red-600 text-white text-xs sm:text-sm px-4 py-2.5 flex items-center justify-between gap-2">
            <span>{statusError}</span>
            <button type="button" onClick={() => setStatusError('')} className="underline font-bold">
              Dismiss
            </button>
          </div>
        )}

        {sosSentMsg && (
          <div className="bg-rose-700 text-white text-xs sm:text-sm px-4 py-2.5 flex items-center justify-between gap-2">
            <span>{sosSentMsg}</span>
            <button type="button" onClick={() => setSosSentMsg('')} className="underline font-bold">
              OK
            </button>
          </div>
        )}

        {/* Top Greeting Header */}
        <header className="px-4 sm:px-7 pt-5 pb-3">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative h-12 w-12 rounded-full bg-[#1F7A4D] text-white flex items-center justify-center font-extrabold text-lg shadow-sm shrink-0">
                {firstName.slice(0, 1).toUpperCase()}
                <span
                  className={`absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white ${
                    rider.isOnline ? 'bg-emerald-500' : 'bg-gray-400'
                  }`}
                />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-extrabold text-[#132A1C] truncate">
                  {getGreeting()}, {firstName}!
                </h1>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#4B5563]">
                  <span>Let&apos;s get you on the road.</span>
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <MapPin className="h-3 w-3 text-primary" />
                    GPS: {gpsStatus}
                  </span>
                  {batteryPct !== null && (
                    <span className="inline-flex items-center gap-1 text-[11px]">
                      <Battery className="h-3 w-3" /> {batteryPct}%
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Online / Offline Switch Pill */}
            <button
              type="button"
              onClick={handleToggle}
              aria-pressed={rider.isOnline}
              className="inline-flex items-center gap-2.5 rounded-full bg-white border border-[#DCEAE0] px-3.5 py-2 shadow-sm hover:shadow transition shrink-0"
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  rider.isOnline ? 'bg-emerald-500' : 'bg-gray-400'
                }`}
              />
              <span className="text-xs sm:text-sm font-bold text-[#132A1C]">
                {rider.isOnline ? 'Online' : 'Offline'}
              </span>
              <span
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  rider.isOnline ? 'bg-[#1F7A4D]' : 'bg-gray-300'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    rider.isOnline ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-7 py-3 pb-28 lg:pb-8 space-y-5">
          {children}

          {/* Mobile SOS button */}
          <div className="lg:hidden pt-1">
            <button
              type="button"
              onMouseDown={startSosHold}
              onMouseUp={cancelSosHold}
              onMouseLeave={cancelSosHold}
              onTouchStart={startSosHold}
              onTouchEnd={cancelSosHold}
              className="relative overflow-hidden w-full min-h-[48px] rounded-xl bg-rose-50 border border-rose-300 text-rose-800 font-bold text-sm flex items-center justify-center gap-2 select-none"
            >
              {sosHolding && (
                <span
                  className="absolute inset-y-0 left-0 bg-rose-600/25 transition-all"
                  style={{ width: `${sosProgress}%` }}
                />
              )}
              <ShieldAlert className="h-4 w-4 relative z-10" />
              <span className="relative z-10">
                {sosHolding ? `Hold for SOS (${sosProgress}%)...` : 'Hold 2s for Emergency SOS'}
              </span>
            </button>
          </div>
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E5EFE7]">
        <div className="grid grid-cols-4">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`min-h-[56px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold ${
                  active ? 'text-primary' : 'text-text-secondary'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {offers.length > 0 && (
        <OfferModal
          offer={offers[0]}
          onAccept={() => acceptOffer(offers[0].orderId)}
          onDecline={() => declineOffer(offers[0].orderId, 'rider_declined')}
        />
      )}
    </div>
  );
}
