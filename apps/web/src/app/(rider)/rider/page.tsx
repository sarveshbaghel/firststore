'use client';

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { formatINR } from '@firststore/shared';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Package,
  Phone,
  Star,
  Store,
  Wallet,
} from 'lucide-react';
import { ApiError, riderFetch } from '@/lib/rider/api';
import { useRider } from '@/lib/rider/rider-context';

const RiderLeafletMap = dynamic(() => import('@/components/rider/RiderLeafletMap'), {
  ssr: false,
  loading: () => (
    <div className="w-full h-44 rounded-xl bg-[#EEF4F0] border border-[#E5EFE7] animate-pulse" />
  ),
});

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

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
  const [weeklyItems, setWeeklyItems] = useState<{ createdAt?: string; deliveredAt?: string; total?: number; amount?: number }[]>([]);

  useEffect(() => {
    if (!rider) return;
    riderFetch<{ items?: any[] }>('/v1/rider/earnings?range=week')
      .then((res) => setWeeklyItems(res.items || []))
      .catch(() => {});
  }, [rider?.id, rider?.todayStats?.deliveries]);

  const weeklyBars = useMemo(() => {
    const todayIdx = new Date().getDay();
    const order = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun
    const buckets: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };

    for (const item of weeklyItems) {
      const dt = item.deliveredAt || item.createdAt;
      if (!dt) continue;
      const d = new Date(dt).getDay();
      buckets[d] = (buckets[d] || 0) + Number(item.total ?? item.amount ?? 0);
    }

    if ((rider?.todayStats?.earnings ?? 0) > buckets[todayIdx]) {
      buckets[todayIdx] = rider?.todayStats?.earnings ?? 0;
    }

    const maxVal = Math.max(100, ...Object.values(buckets));
    return order.map((dayNum) => {
      const amount = buckets[dayNum] || 0;
      const pct = amount > 0 ? Math.max(14, Math.round((amount / maxVal) * 100)) : 8;
      return {
        day: DAY_LABELS[dayNum],
        amount,
        pct,
        isToday: dayNum === todayIdx,
      };
    });
  }, [weeklyItems, rider?.todayStats?.earnings]);

  if (!rider) return null;

  const codPct = rider.codLimit > 0 ? Math.round((rider.cashHeld / rider.codLimit) * 100) : 0;
  const order = activeDelivery?.order;
  const step = activeDelivery?.step;

  const pickupCoords = order?.storeId?.location?.coordinates
    ? {
        lat: order.storeId.location.coordinates[1],
        lng: order.storeId.location.coordinates[0],
        label: order.storeId.name,
      }
    : null;

  const dropoffCoords =
    order?.deliveryAddress?.lat && order?.deliveryAddress?.lng
      ? {
          lat: order.deliveryAddress.lat,
          lng: order.deliveryAddress.lng,
          label: order.customerName || 'Customer',
        }
      : null;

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
          : 0;
      const res = await riderFetch<{ earning: number }>(`/v1/rider/orders/${order._id}/deliver`, {
        method: 'POST',
        body: JSON.stringify({ deliveryOtp: deliveryOtp.trim(), codAmount }),
      });
      setDeliveryOtp('');
      setCodCollectedInput('');
      setMsg(`Delivered! Earned ${formatINR(res.earning)}.`);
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
        body: JSON.stringify({ reason: failReason, note: failNote.trim() }),
      });
      setFailMode(false);
      setFailNote('');
      setMsg('Delivery failure logged. Return items to store.');
      await Promise.all([refreshActiveDelivery(), refreshMe()]);
    } catch (e: any) {
      setErr(e?.message || 'Could not log failure');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {rider.status !== 'approved' && rider.status !== 'active' && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-amber-900">Complete KYC to go online</p>
            <p className="text-xs text-amber-800">
              Current KYC status:{' '}
              <span className="font-semibold uppercase">{rider.status.replace(/_/g, ' ')}</span>
            </p>
          </div>
          <Link
            href="/rider/onboarding"
            className="min-h-[40px] px-4 rounded-xl bg-primary text-white text-xs font-bold flex items-center shrink-0"
          >
            Open KYC
          </Link>
        </div>
      )}

      {/* Top 4 KPI Stat Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl bg-white border border-[#E5EFE7] p-4 shadow-sm flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-[#E8F5EC] text-[#1F7A4D] flex items-center justify-center shrink-0">
            <Package className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xl sm:text-2xl font-extrabold text-[#132A1C] leading-none">
              {rider.todayStats?.deliveries ?? 0}
            </p>
            <p className="text-xs text-[#6B7280] mt-1 truncate">Today&apos;s Deliveries</p>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5EFE7] p-4 shadow-sm flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-[#E8F0FE] text-[#1E56A0] flex items-center justify-center shrink-0">
            <Wallet className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xl sm:text-2xl font-extrabold text-[#132A1C] leading-none">
              {formatINR(rider.todayStats?.earnings ?? 0)}
            </p>
            <p className="text-xs text-[#6B7280] mt-1 truncate">Today&apos;s Earnings</p>
          </div>
        </div>

        <div
          className={`rounded-2xl bg-white border p-4 shadow-sm flex items-center gap-3.5 ${
            codPct >= 100
              ? 'border-red-300 bg-red-50/40'
              : codPct >= rider.codWarnPercent
              ? 'border-amber-300 bg-amber-50/40'
              : 'border-[#E5EFE7]'
          }`}
        >
          <div className="h-11 w-11 rounded-xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
            <Clock className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xl sm:text-2xl font-extrabold text-[#132A1C] leading-none">
              {formatINR(rider.cashHeld)}
            </p>
            <p className="text-xs text-[#6B7280] mt-1 truncate">
              {codPct >= 100 ? 'COD Limit Reached' : 'COD in Hand'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-[#E5EFE7] p-4 shadow-sm flex items-center gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
            <Star className="h-5 w-5 fill-current" />
          </div>
          <div className="min-w-0">
            <p className="text-xl sm:text-2xl font-extrabold text-[#132A1C] leading-none">
              {rider.rating.toFixed(1)}
            </p>
            <p className="text-xs text-[#6B7280] mt-1 truncate">Rider Rating</p>
          </div>
        </div>
      </section>

      {msg && (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {err && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-semibold">
          {err}
        </div>
      )}

      {/* Main Dashboard 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Active Order + Today's Earnings Chart */}
        <div className="lg:col-span-7 space-y-5">
          <section
            id="active-order"
            aria-live="polite"
            className="rounded-2xl bg-white border border-[#E5EFE7] p-5 shadow-sm space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    order ? 'bg-emerald-500' : 'bg-gray-300'
                  }`}
                />
                <h2 className="text-base font-extrabold text-[#132A1C]">Active Order</h2>
              </div>
              {order && (
                <span className="px-2.5 py-1 rounded-full bg-[#EDF7F0] text-[#1F7A4D] text-[11px] font-bold uppercase">
                  {order.status.replace(/_/g, ' ')}
                </span>
              )}
            </div>

            {order ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-[#F9FBF9] border border-[#E5EFE7] p-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-14 w-14 rounded-xl bg-[#1F7A4D] text-white flex items-center justify-center shrink-0">
                      <Store className="h-6 w-6" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#132A1C]">#{order.orderNumber}</p>
                      <p className="text-xs font-semibold text-[#4B5563] truncate">
                        {order.customerName}
                      </p>
                      {order.customerPhone && (
                        <a
                          href={`tel:${order.customerPhone}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1F7A4D] mt-0.5"
                        >
                          <Phone className="h-3 w-3" /> {order.customerPhone}
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-5">
                    <div>
                      <p className="text-xs font-bold text-[#132A1C]">
                        {activeDelivery.codAmountDue > 0
                          ? formatINR(activeDelivery.codAmountDue)
                          : 'Prepaid'}
                      </p>
                      <p className="text-[11px] text-[#6B7280]">Collection</p>
                    </div>
                    {step === 'go_to_store' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleArrivedStore}
                        className="min-h-[40px] px-4 rounded-full bg-[#1F7A4D] hover:bg-[#165B39] text-white text-xs font-bold transition-colors"
                      >
                        {busy ? 'Updating...' : 'Arrived at Store'}
                      </button>
                    )}
                  </div>
                </div>

                {step === 'enter_handover' && (
                  <form onSubmit={handlePickup} className="space-y-3">
                    <label className="block text-sm font-bold text-[#132A1C]">
                      Enter 4-Digit Store Handover Code ({activeDelivery.handoverAttemptsRemaining}{' '}
                      attempts left)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        required
                        value={handoverCode}
                        onChange={(e) => setHandoverCode(e.target.value.replace(/\D/g, ''))}
                        placeholder="4-digit code"
                        className="flex-1 min-h-[44px] px-4 rounded-xl border border-[#D1D5DB] text-base font-mono tracking-[0.4em]"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[44px] px-5 rounded-full bg-[#1F7A4D] hover:bg-[#165B39] text-white font-bold text-xs sm:text-sm"
                      >
                        {busy ? 'Verifying...' : 'Start Delivery'}
                      </button>
                    </div>
                  </form>
                )}

                {step === 'go_to_customer' && (
                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleArrivedCustomer(false)}
                      className="w-full min-h-[46px] rounded-full bg-[#1F7A4D] hover:bg-[#165B39] text-white font-bold text-sm flex items-center justify-center gap-2"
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
                          className="w-full min-h-[42px] px-3 rounded-lg border border-border bg-surface text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => handleArrivedCustomer(true)}
                          className="min-h-[40px] px-4 rounded-lg bg-accent text-text-primary font-bold text-xs"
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
                            className="w-full min-h-[42px] px-3 rounded-lg border border-border bg-surface text-sm"
                          />
                        </div>
                      )}

                      <label className="block text-sm font-bold text-[#132A1C]">
                        Enter 4-Digit Customer Delivery OTP (
                        {activeDelivery.deliveryOtpAttemptsRemaining} attempts left)
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        required
                        value={deliveryOtp}
                        onChange={(e) => setDeliveryOtp(e.target.value.replace(/\D/g, ''))}
                        placeholder="4-digit OTP from customer"
                        className="w-full min-h-[46px] px-4 rounded-xl border border-[#D1D5DB] text-base font-mono tracking-[0.4em]"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full min-h-[46px] rounded-full bg-[#1F7A4D] hover:bg-[#165B39] text-white font-bold text-sm"
                      >
                        {busy ? 'Completing...' : 'Complete Delivery'}
                      </button>
                    </form>

                    {!failMode ? (
                      <button
                        type="button"
                        onClick={() => setFailMode(true)}
                        className="w-full min-h-[42px] rounded-xl border border-red-300 text-red-700 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <AlertTriangle className="h-4 w-4" /> Can&apos;t Deliver? Report Failure
                      </button>
                    ) : (
                      <form
                        onSubmit={handleFail}
                        className="rounded-xl border border-red-200 bg-red-50 p-3 space-y-2.5"
                      >
                        <select
                          value={failReason}
                          onChange={(e) => setFailReason(e.target.value as any)}
                          className="w-full min-h-[42px] px-3 rounded-lg border border-border bg-surface text-sm"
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
                          className="w-full min-h-[42px] px-3 rounded-lg border border-border bg-surface text-sm"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setFailMode(false)}
                            className="flex-1 min-h-[42px] rounded-lg border border-border bg-surface text-xs font-bold"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={busy}
                            className="flex-1 min-h-[42px] rounded-lg bg-red-600 text-white text-xs font-bold"
                          >
                            Confirm Failure
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[#F9FBF9] border border-[#E5EFE7] p-6 text-center space-y-1.5">
                <p className="text-sm font-bold text-[#132A1C]">
                  {rider.isOnline
                    ? 'Waiting for nearby store dispatch offers...'
                    : 'You are currently Offline'}
                </p>
                <p className="text-xs text-[#6B7280]">
                  {rider.isOnline
                    ? 'New delivery offers appear automatically with a 20-second countdown.'
                    : 'Switch Online in the top right with location enabled to start receiving orders.'}
                </p>
              </div>
            )}
          </section>

          {/* Today's Earnings & Weekly Chart Card (real data + fixed bar height container) */}
          <section className="rounded-2xl bg-white border border-[#E5EFE7] p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#1F7A4D]" />
                <h2 className="text-base font-extrabold text-[#132A1C]">Today&apos;s Earnings</h2>
              </div>
              <Link
                href="/rider/earnings"
                className="inline-flex items-center gap-1 rounded-full border border-[#E5EFE7] px-3 py-1 text-xs font-semibold text-[#4B5563] hover:text-[#1F7A4D]"
              >
                This Week <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6">
              <div>
                <p className="text-3xl font-extrabold text-[#132A1C]">
                  {formatINR(rider.todayStats?.earnings ?? 0)}
                </p>
                <p className="text-xs font-semibold text-[#1F7A4D] mt-1.5">
                  {rider.todayStats?.deliveries ?? 0} deliveries completed today
                </p>
              </div>

              <div className="flex items-end gap-2.5 h-28 pt-2">
                {weeklyBars.map((bar) => (
                  <div
                    key={bar.day}
                    title={`${bar.day}: ${formatINR(bar.amount)}`}
                    className="flex flex-col items-center gap-1.5 h-full"
                  >
                    <div className="flex-1 w-full flex items-end justify-center">
                      <div
                        className={`w-5 rounded-t-md transition-all ${
                          bar.isToday ? 'bg-[#1F7A4D]' : 'bg-[#A7D7B8]'
                        }`}
                        style={{ height: `${bar.pct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-medium ${
                        bar.isToday ? 'text-[#1F7A4D] font-bold' : 'text-[#6B7280]'
                      }`}
                    >
                      {bar.day}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Live Delivery Leaflet Map + Quick Summary */}
        <div className="lg:col-span-5 space-y-5">
          <section
            id="live-delivery"
            className="rounded-2xl bg-white border border-[#E5EFE7] p-5 shadow-sm space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#132A1C]">Live Delivery</h2>
              {dropoffCoords && (
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${dropoffCoords.lat},${dropoffCoords.lng}&travelmode=two_wheeler`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1F7A4D] hover:underline"
                >
                  <Navigation className="h-3.5 w-3.5" /> Open Maps
                </a>
              )}
            </div>

            <RiderLeafletMap
              riderPos={lastPosition}
              pickupPos={pickupCoords}
              dropoffPos={dropoffCoords}
            />

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[#F9FBF9] border border-[#E5EFE7] p-3 flex items-start gap-2.5">
                <span className="h-7 w-7 rounded-lg bg-[#E6F4EB] text-[#1F7A4D] flex items-center justify-center shrink-0">
                  <Store className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase text-[#6B7280]">Pickup</p>
                  <p className="font-bold text-[#132A1C] truncate">
                    {order?.storeId?.name || 'Assigned Store'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#F9FBF9] border border-[#E5EFE7] p-3 flex items-start gap-2.5">
                <span className="h-7 w-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                  <MapPin className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase text-[#6B7280]">Dropoff</p>
                  <p className="font-bold text-[#132A1C] truncate">
                    {order?.deliveryAddress?.street || 'Customer Pin'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section className="rounded-2xl bg-white border border-[#E5EFE7] p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#132A1C]">Quick Summary</h2>
              <Link
                href="/rider/earnings"
                className="inline-flex items-center gap-1 text-xs font-bold text-[#1F7A4D] hover:underline"
              >
                View All <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="divide-y divide-[#F1F5F2] text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-[#132A1C]">
                  <CheckCircle2 className="h-4 w-4 text-[#1F7A4D]" />
                  Deliveries Today
                </span>
                <span className="font-bold text-[#1F7A4D]">
                  {rider.todayStats?.deliveries ?? 0}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-[#132A1C]">
                  <Wallet className="h-4 w-4 text-[#1F7A4D]" />
                  COD Cash Limit
                </span>
                <Link href="/rider/cod" className="font-bold text-[#132A1C] hover:text-[#1F7A4D]">
                  {formatINR(rider.cashHeld)} / {formatINR(rider.codLimit)}
                </Link>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-[#132A1C]">
                  <Star className="h-4 w-4 text-accent" />
                  Availability Status
                </span>
                <span className="font-bold text-[#4B5563]">
                  {rider.isOnline ? 'Online & Ready' : 'Offline'}
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
