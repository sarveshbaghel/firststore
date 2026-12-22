'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { formatINR } from '@firststore/shared';
import {
  AlertTriangle,
  CheckCircle2,
  MapPin,
  Navigation,
  Phone,
  Star,
  Wallet,
} from 'lucide-react';
import { ApiError, riderFetch } from '../lib/api';
import { useRider } from '../lib/rider-context';

export default function RiderHomePage() {
  const { rider, activeDelivery, lastPosition, refreshActiveDelivery, refreshMe } = useRider();

  const [handoverCode, setHandoverCode] = useState('');
  const [deliveryOtp, setDeliveryOtp] = useState('');
  const [codCollectedInput, setCodCollectedInput] = useState('');
  const [outsideDist, setOutsideDist] = useState<number | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [failMode, setFailMode] = useState(false);
  const [failReason, setFailReason] = useState<
    'customer_unreachable' | 'wrong_address' | 'customer_refused' | 'damaged_in_transit'
  >('customer_unreachable');
  const [failNote, setFailNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  if (!rider) return null;

  const codPct = rider.codLimit > 0 ? Math.round((rider.cashHeld / rider.codLimit) * 100) : 0;
  const codColor =
    codPct >= 100
      ? 'border-red-500 bg-red-50 text-red-900'
      : codPct >= rider.codWarnPercent
      ? 'border-amber-500 bg-amber-50 text-amber-900'
      : 'border-border bg-surface';

  const order = activeDelivery?.order;
  const step = activeDelivery?.step;

  const handleArrivedStore = async () => {
    if (!order) return;
    setBusy(true);
    setErr('');
    try {
      await riderFetch(`/v1/rider/orders/${order._id}/arrived-store`, { method: 'POST' });
      await refreshActiveDelivery();
    } catch (e: any) {
      setErr(e?.message || 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setBusy(true);
    setErr('');
    try {
      await riderFetch(`/v1/rider/orders/${order._id}/pickup`, {
        method: 'POST',
        body: JSON.stringify({ handoverCode: handoverCode.trim() }),
      });
      setHandoverCode('');
      await refreshActiveDelivery();
    } catch (e: any) {
      setErr(e?.message || 'Invalid handover code');
      await refreshActiveDelivery();
    } finally {
      setBusy(false);
    }
  };

  const handleArrivedCustomer = async (useOverride = false) => {
    if (!order) return;
    setBusy(true);
    setErr('');
    try {
      const coords = lastPosition || {
        lat: order.deliveryAddress.lat,
        lng: order.deliveryAddress.lng,
      };
      await riderFetch(`/v1/rider/orders/${order._id}/arrived-customer`, {
        method: 'POST',
        body: JSON.stringify({
          lat: coords.lat,
          lng: coords.lng,
          override: useOverride,
          reason: useOverride ? overrideReason || 'Poor GPS accuracy' : undefined,
        }),
      });
      setOutsideDist(null);
      await refreshActiveDelivery();
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 422 && e.data?.distanceMeters) {
        setOutsideDist(e.data.distanceMeters);
      }
      setErr(e?.message || 'Outside geofence');
    } finally {
      setBusy(false);
    }
  };

  const handleDeliver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const codAmount =
        activeDelivery.codAmountDue > 0
          ? Number(codCollectedInput || activeDelivery.codAmountDue)
          : undefined;
      const res = await riderFetch<{ earning: number }>(`/v1/rider/orders/${order._id}/deliver`, {
        method: 'POST',
        body: JSON.stringify({ deliveryOtp: deliveryOtp.trim(), codAmount }),
      });
      setDeliveryOtp('');
      setCodCollectedInput('');
      setMsg(`Delivered! Earned ₹${res.earning}.`);
      await Promise.all([refreshActiveDelivery(), refreshMe()]);
    } catch (e: any) {
      setErr(e?.message || 'Invalid delivery OTP');
      await refreshActiveDelivery();
    } finally {
      setBusy(false);
    }
  };

  const handleFail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setBusy(true);
    setErr('');
    try {
      await riderFetch(`/v1/rider/orders/${order._id}/fail`, {
        method: 'POST',
        body: JSON.stringify({ reason: failReason, note: failNote }),
      });
      setFailMode(false);
      setFailNote('');
      setMsg('Marked delivery failed. Return items to store.');
      await Promise.all([refreshActiveDelivery(), refreshMe()]);
    } catch (e: any) {
      setErr(e?.message || 'Unable to mark failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {!['approved', 'active'].includes(rider.status) && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-amber-900">
              KYC Status: {rider.status.replace('_', ' ').toUpperCase()}
            </p>
            <p className="text-xs text-amber-800">
              {rider.statusReason || 'Complete onboarding to start receiving delivery offers.'}
            </p>
          </div>
          <Link
            href="/onboarding"
            className="min-h-[44px] px-4 rounded-xl bg-primary text-white text-xs font-bold flex items-center shrink-0"
          >
            Open KYC
          </Link>
        </div>
      )}

      {/* Stat Cards */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-surface border border-border shadow-sm">
          <p className="text-xs text-text-secondary">Today&apos;s Earnings</p>
          <p className="text-xl font-bold text-primary mt-1">
            {formatINR(rider.todayStats?.earnings ?? 0)}
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-surface border border-border shadow-sm">
          <p className="text-xs text-text-secondary">Deliveries Today</p>
          <p className="text-xl font-bold mt-1">{rider.todayStats?.deliveries ?? 0}</p>
        </div>
        <div className="p-3.5 rounded-xl bg-surface border border-border shadow-sm">
          <p className="text-xs text-text-secondary flex items-center gap-1">
            <Star className="h-3.5 w-3.5 text-accent" /> Rating
          </p>
          <p className="text-xl font-bold mt-1">{rider.rating.toFixed(1)}</p>
        </div>
        <div className={`p-3.5 rounded-xl border shadow-sm ${codColor}`}>
          <p className="text-xs flex items-center gap-1">
            <Wallet className="h-3.5 w-3.5" /> COD in Hand
          </p>
          <p className="text-xl font-bold mt-1">{formatINR(rider.cashHeld)}</p>
          {codPct >= 100 && <p className="text-[11px] font-bold">Limit reached — deposit cash</p>}
        </div>
      </section>

      {rider.isOnline && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs text-emerald-900">
          Keep this app open during deliveries so live GPS tracking stays active (mobile browsers throttle background tabs).
        </div>
      )}

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {err && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-semibold">
          {err}
        </div>
      )}

      {/* Active Delivery Stepper */}
      {order ? (
        <section
          aria-live="polite"
          className="bg-surface rounded-2xl border border-border p-4 sm:p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-border pb-3">
            <div>
              <p className="text-xs font-bold uppercase text-primary">Active Delivery</p>
              <h2 className="text-lg font-extrabold">{order.orderNumber}</h2>
            </div>
            <span className="px-3 py-1 rounded-full bg-background border border-border text-xs font-bold uppercase">
              {order.status.replace(/_/g, ' ')}
            </span>
          </div>

          {/* Store & Customer Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-background border border-border p-3 space-y-1">
              <p className="text-xs font-bold text-text-secondary uppercase">Pickup Store</p>
              <p className="font-bold">{order.storeId?.name}</p>
              <p className="text-xs text-text-secondary">{order.storeId?.address}</p>
              {order.storeId?.location?.coordinates && (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${order.storeId.location.coordinates[1]},${order.storeId.location.coordinates[0]}&travelmode=two_wheeler`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-primary pt-1"
                >
                  <Navigation className="h-3.5 w-3.5" /> Navigate to Store
                </a>
              )}
            </div>

            <div className="rounded-xl bg-background border border-border p-3 space-y-1">
              <p className="text-xs font-bold text-text-secondary uppercase">Drop Location</p>
              <p className="font-bold">{order.customerName}</p>
              <p className="text-xs text-text-secondary">
                {order.deliveryAddress?.house}, {order.deliveryAddress?.street}, {order.deliveryAddress?.city}
              </p>
              <div className="flex items-center gap-3 pt-1">
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${order.deliveryAddress.lat},${order.deliveryAddress.lng}&travelmode=two_wheeler`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-primary"
                >
                  <Navigation className="h-3.5 w-3.5" /> Navigate
                </a>
                {order.customerPhone && (
                  <a
                    href={`tel:${order.customerPhone}`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-primary"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call Customer
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Step Actions */}
          {step === 'go_to_store' && (
            <button
              type="button"
              disabled={busy}
              onClick={handleArrivedStore}
              className="w-full min-h-[48px] rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm"
            >
              {busy ? 'Updating...' : 'Arrived at Store'}
            </button>
          )}

          {step === 'enter_handover' && (
            <form onSubmit={handlePickup} className="space-y-3">
              <label className="block text-sm font-bold">
                Enter 4-Digit Store Handover Code ({activeDelivery.handoverAttemptsRemaining} attempts left)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                required
                value={handoverCode}
                onChange={(e) => setHandoverCode(e.target.value.replace(/\D/g, ''))}
                placeholder="4-digit code from store"
                className="w-full min-h-[48px] px-4 rounded-xl border border-border text-base font-mono tracking-[0.4em]"
              />
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[48px] rounded-xl bg-primary text-white font-bold text-sm"
              >
                {busy ? 'Verifying...' : 'Confirm Pickup & Start Delivery'}
              </button>
            </form>
          )}

          {step === 'go_to_customer' && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleArrivedCustomer(false)}
                className="w-full min-h-[48px] rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <MapPin className="h-4 w-4" />
                <span>{busy ? 'Checking GPS...' : 'Arrived at Customer Location'}</span>
              </button>

              {outsideDist !== null && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-2">
                  <p className="text-xs font-bold text-amber-900">
                    GPS shows {outsideDist}m from pin. If GPS signal is weak, log an override:
                  </p>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Reason (e.g. Basement / poor GPS)"
                    className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-surface text-base sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleArrivedCustomer(true)}
                    className="min-h-[44px] px-4 rounded-lg bg-accent text-text-primary font-bold text-xs"
                  >
                    Use Documented GPS Override
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 'enter_delivery_otp' && (
            <div className="space-y-4">
              <form onSubmit={handleDeliver} className="space-y-3">
                {activeDelivery.codAmountDue > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 space-y-2">
                    <p className="text-sm font-extrabold text-amber-900">
                      Collect COD Cash: {formatINR(activeDelivery.codAmountDue)}
                    </p>
                    <input
                      type="number"
                      required
                      value={codCollectedInput}
                      onChange={(e) => setCodCollectedInput(e.target.value)}
                      placeholder={`Enter ${activeDelivery.codAmountDue}`}
                      className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-surface text-base sm:text-sm"
                    />
                  </div>
                )}

                <label className="block text-sm font-bold">
                  Enter 4-Digit Customer Delivery OTP ({activeDelivery.deliveryOtpAttemptsRemaining} attempts left)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={deliveryOtp}
                  onChange={(e) => setDeliveryOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="4-digit OTP from customer"
                  className="w-full min-h-[48px] px-4 rounded-xl border border-border text-base font-mono tracking-[0.4em]"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] rounded-xl bg-primary text-white font-bold text-sm"
                >
                  {busy ? 'Completing...' : 'Complete Delivery'}
                </button>
              </form>

              {!failMode ? (
                <button
                  type="button"
                  onClick={() => setFailMode(true)}
                  className="w-full min-h-[44px] rounded-xl border border-red-300 text-red-700 text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <AlertTriangle className="h-4 w-4" /> Can&apos;t Deliver? Report Failure
                </button>
              ) : (
                <form onSubmit={handleFail} className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-2.5">
                  <select
                    value={failReason}
                    onChange={(e) => setFailReason(e.target.value as any)}
                    className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-surface text-base sm:text-sm"
                  >
                    <option value="customer_unreachable">Customer unreachable</option>
                    <option value="wrong_address">Wrong address</option>
                    <option value="customer_refused">Customer refused order</option>
                    <option value="damaged_in_transit">Damaged in transit</option>
                  </select>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={failNote}
                    onChange={(e) => setFailNote(e.target.value)}
                    placeholder="Mandatory note (e.g. Called 3 times)"
                    className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-surface text-base sm:text-sm"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setFailMode(false)}
                      className="flex-1 min-h-[44px] rounded-lg border border-border bg-surface text-xs font-bold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 min-h-[44px] rounded-lg bg-red-600 text-white text-xs font-bold"
                    >
                      Confirm Failure
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </section>
      ) : (
        <section className="bg-surface rounded-2xl border border-border p-8 text-center space-y-2 shadow-sm">
          <p className="text-base font-bold text-text-primary">
            {rider.isOnline ? 'Waiting for nearby store dispatch offers...' : 'You are currently Offline'}
          </p>
          <p className="text-xs text-text-secondary">
            {rider.isOnline
              ? 'New delivery offers appear automatically with a 20-second countdown.'
              : 'Tap "Go Online" above with location enabled to start receiving orders.'}
          </p>
        </section>
      )}
    </div>
  );
}
