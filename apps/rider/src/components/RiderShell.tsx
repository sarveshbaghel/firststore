'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Battery,
  Bike,
  Download,
  IndianRupee,
  MapPin,
  ShieldAlert,
  User,
  Wallet,
  WifiOff,
} from 'lucide-react';
import { riderFetch } from '../lib/api';
import { RiderOfferItem, useRider } from '../lib/rider-context';

function OfferModal({
  offer,
  onAccept,
  onDecline,
}: {
  offer: RiderOfferItem;
  onAccept: () => Promise<void>;
  onDecline: () => Promise<void>;
}) {
  const [secsLeft, setSecsLeft] = useState(() =>
    Math.max(0, Math.ceil((new Date(offer.expiresAt).getTime() - Date.now()) / 1000))
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      const rem = Math.max(0, Math.ceil((new Date(offer.expiresAt).getTime() - Date.now()) / 1000));
      setSecsLeft(rem);
    }, 250);
    return () => clearInterval(id);
  }, [offer.expiresAt]);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div
        role="dialog"
        aria-live="assertive"
        className="w-full sm:max-w-md bg-surface rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl border border-border space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase text-primary">New Delivery Offer</p>
            <h2 className="text-lg font-extrabold text-text-primary">{offer.storeName}</h2>
          </div>
          <span className="px-3 py-1.5 rounded-full bg-accent text-text-primary text-base font-extrabold">
            {secsLeft}s
          </span>
        </div>

        <div className="rounded-xl bg-background border border-border p-3.5 space-y-1.5 text-sm">
          <p className="font-semibold text-text-primary">
            Pickup: {offer.distanceToStoreKm} km away • {offer.itemCount} items
          </p>
          <p className="text-xs text-text-secondary">Drop Area: {offer.dropArea}</p>
          <div className="flex items-center justify-between pt-2 border-t border-border">
            <span className="font-bold text-primary text-base">Est. Payout: ₹{offer.payoutEstimate}</span>
            {offer.codAmount > 0 && (
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-xs font-bold">
                COD: ₹{offer.codAmount}
              </span>
            )}
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onDecline().finally(() => setBusy(false));
            }}
            className="flex-1 min-h-[48px] rounded-xl border border-border font-bold text-sm text-text-secondary"
          >
            Decline
          </button>
          <button
            type="button"
            disabled={busy || secsLeft <= 0}
            onClick={async () => {
              setBusy(true);
              await onAccept().finally(() => setBusy(false));
            }}
            className="flex-[2] min-h-[48px] rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-base"
          >
            {busy ? 'Accepting...' : 'Accept Delivery'}
          </button>
        </div>
      </div>
    </div>
  );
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
    installPromptEvent,
    triggerInstall,
    toggleOnline,
    acceptOffer,
    declineOffer,
  } = useRider();

  const [statusError, setStatusError] = useState('');
  const [sosHolding, setSosHolding] = useState(false);
  const [sosProgress, setSosProgress] = useState(0);
  const [sosSentMsg, setSosSentMsg] = useState('');
  const sosTimerRef = useRef<NodeJS.Timeout | null>(null);

  if (['/login', '/signup', '/status'].includes(pathname)) {
    return <>{children}</>;
  }

  if (loading || !rider) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-background">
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
            location: lastPosition ? { lat: lastPosition.lat, lng: lastPosition.lng } : { lat: 26.8549, lng: 75.8189 },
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

  const navItems = [
    { href: '/', label: 'Deliver', icon: Bike },
    { href: '/earnings', label: 'Earnings', icon: IndianRupee },
    { href: '/cod', label: 'COD Cash', icon: Wallet },
    { href: '/profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-background text-text-primary">
      {!isOnlineNet && (
        <div className="bg-amber-600 text-white text-xs px-4 py-2 flex items-center justify-center gap-2 font-semibold">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Offline — GPS pings queued and will sync when reconnected.</span>
        </div>
      )}

      {installPromptEvent && (
        <div className="bg-primary text-white text-xs px-4 py-2 flex items-center justify-between gap-2">
          <span className="font-medium">Install FirstStore Rider for faster access</span>
          <button
            type="button"
            onClick={triggerInstall}
            className="min-h-[36px] px-3 rounded-lg bg-white text-primary font-bold flex items-center gap-1"
          >
            <Download className="h-3.5 w-3.5" /> Install
          </button>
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

      <header className="sticky top-0 z-30 bg-surface border-b border-border shadow-sm">
        <div className="max-w-3xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-primary text-white flex items-center justify-center font-bold shrink-0">
              <Bike className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{rider.name}</p>
              <div className="flex items-center gap-2 text-[11px] text-text-secondary">
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="h-3 w-3 text-primary" />
                  GPS: {gpsStatus}
                </span>
                {batteryPct !== null && (
                  <span className="inline-flex items-center gap-0.5">
                    <Battery className="h-3 w-3" /> {batteryPct}%
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggle}
            className={`min-h-[44px] px-4 rounded-full text-xs sm:text-sm font-bold transition ${
              rider.isOnline
                ? 'bg-primary text-white'
                : 'bg-gray-200 text-text-primary hover:bg-gray-300'
            }`}
          >
            {rider.isOnline ? 'Online' : 'Go Online'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-3 sm:px-5 py-4 pb-28 space-y-4">
        {children}

        {/* Hold 2s SOS button */}
        <div className="pt-2">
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

      <nav className="fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-border">
        <div className="max-w-3xl mx-auto grid grid-cols-4">
          {navItems.map((item) => {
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
