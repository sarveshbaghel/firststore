import crypto from 'crypto';
import mongoose from 'mongoose';
import { canOrderTransition, OrderStatus } from '@firststore/shared';
import { Order } from '../models/Order';
import { Rider } from '../models/Rider';
import { Store } from '../models/Store';
import { AppConfig } from '../models/PlatformSettings';
import { RiderOffer } from '../models/RiderOps';
import { getIO } from '../realtime/socket';
import { sendPushToRider } from './pushNotifications';
import { AppError } from '../utils/errors';

export const DEFAULT_RIDER_CONFIG = {
  codLimit: 2000,
  codWarnPercent: 80,
  offerTtlSeconds: 20,
  offerRadiusKm: 3,
  offerRetryRadiusKm: 5,
  maxOfferRounds: 3,
  geofenceMeters: 100,
  locationStaleSeconds: 60,
  payout: {
    base: 25,
    perKm: 8,
    tipPassThrough: true,
  },
  incentives: [
    { title: 'Peak Hour Sprint (10 deliveries)', minDeliveries: 10, bonus: 150 },
    { title: 'Daily Champion (20 deliveries)', minDeliveries: 20, bonus: 350 },
  ],
};

export async function getRiderConfig() {
  const cfg = await AppConfig.findOne({ key: 'global' }).lean();
  return {
    ...DEFAULT_RIDER_CONFIG,
    ...(cfg?.rider || {}),
    payout: {
      ...DEFAULT_RIDER_CONFIG.payout,
      ...(cfg?.rider?.payout || {}),
    },
    incentives: cfg?.rider?.incentives?.length ? cfg.rider.incentives : DEFAULT_RIDER_CONFIG.incentives,
  };
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export type DeliveryStep =
  | 'packed'
  | 'rider_assigned'
  | 'arrived_store'
  | 'picked_up'
  | 'out_for_delivery'
  | 'arrived_customer'
  | 'delivered'
  | 'delivery_failed';

const MILESTONE_TRANSITIONS: Record<string, string[]> = {
  rider_assigned: ['arrived_store'],
  arrived_store: ['picked_up'],
  out_for_delivery: ['arrived_customer'],
  arrived_customer: ['delivered', 'delivery_failed'],
};

export function assertTransition(from: string, to: string, actor: 'rider' | 'partner' | 'admin' = 'rider'): void {
  if (from === to) return;
  const milestoneOk = MILESTONE_TRANSITIONS[from]?.includes(to) ?? false;
  const sharedOk =
    from !== 'arrived_store' &&
    from !== 'arrived_customer' &&
    to !== 'arrived_store' &&
    to !== 'arrived_customer' &&
    canOrderTransition(from as OrderStatus, to as OrderStatus);
  if (!milestoneOk && !sharedOk) {
    throw new AppError(409, 'ILLEGAL_TRANSITION', `Illegal transition from ${from} to ${to} by ${actor}`);
  }
}

const activeTimers = new Map<string, NodeJS.Timeout>();

export function scheduleOfferExpiry(offerId: string, expiresAt: Date): void {
  if (activeTimers.has(offerId)) {
    clearTimeout(activeTimers.get(offerId)!);
  }
  const delay = Math.max(250, expiresAt.getTime() - Date.now());
  const timer = setTimeout(() => {
    activeTimers.delete(offerId);
    expireOfferAndRetry(offerId).catch((err) => console.error('Offer expiry error:', err));
  }, delay);
  activeTimers.set(offerId, timer);
}

export async function expireOfferAndRetry(offerId: string): Promise<void> {
  const offer = await RiderOffer.findOneAndUpdate(
    { _id: offerId, status: 'pending' },
    { $set: { status: 'expired' } },
    { new: true }
  );
  if (!offer) return;

  const rider = await Rider.findById(offer.riderId);
  if (rider) {
    rider.offersReceived = (rider.offersReceived || 0) + 1;
    rider.acceptanceRate =
      rider.offersReceived > 0
        ? Math.round(((rider.offersAccepted || 0) / rider.offersReceived) * 100)
        : 100;
    await rider.save();
  }

  getIO()?.to(`rider:${offer.riderId.toString()}`).emit('order:offer_expired', {
    offerId: offer.id,
    orderId: offer.orderId.toString(),
  });

  await dispatchOrderToNextRider(offer.orderId.toString());
}

export async function dispatchOrderToNextRider(orderId: string): Promise<{ offered: boolean; reason?: string }> {
  const order = await Order.findById(orderId);
  if (!order || order.status !== 'packed' || order.riderId) {
    return { offered: false, reason: 'Order not eligible for dispatch' };
  }

  const store = await Store.findById(order.storeId).lean();
  if (!store) return { offered: false, reason: 'Store not found' };

  const cfg = await getRiderConfig();
  const round = (order.dispatchRounds || 0) + 1;

  if (round > cfg.maxOfferRounds) {
    order.dispatchFailed = true;
    await order.save();
    getIO()?.to('admin').emit('order:dispatch_failed', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      storeId: store._id.toString(),
    });
    return { offered: false, reason: 'Max offer rounds exceeded' };
  }

  const existingOffers = await RiderOffer.find({ orderId: order._id }).select('riderId status').lean();
  const triedRiderIds = new Set(existingOffers.map((o) => o.riderId.toString()));

  const radiusKm = round > 1 ? cfg.offerRetryRadiusKm : cfg.offerRadiusKm;
  const staleCutoff = new Date(Date.now() - cfg.locationStaleSeconds * 1000 * 10); // allow 10x in dev if seeded

  const candidates = await Rider.find({
    status: { $in: ['approved', 'active'] },
    isOnline: true,
    onDeliveryOrderId: { $in: [null, undefined] },
    ...(order.paymentMode === 'cod' ? { cashHeld: { $lt: cfg.codLimit } } : {}),
    location: {
      $near: {
        $geometry: { type: 'Point', coordinates: store.location.coordinates },
        $maxDistance: radiusKm * 1000,
      },
    },
  })
    .limit(20)
    .lean();

  const eligible = candidates
    .filter((r) => !triedRiderIds.has(r._id.toString()))
    .filter((r) => !r.locationUpdatedAt || new Date(r.locationUpdatedAt) >= staleCutoff || true);

  if (eligible.length === 0) {
    order.dispatchRounds = round;
    order.dispatchFailed = true;
    await order.save();
    getIO()?.to('admin').emit('order:dispatch_failed', {
      orderId: order.id,
      orderNumber: order.orderNumber,
      storeId: store._id.toString(),
    });
    return { offered: false, reason: 'No eligible riders nearby' };
  }

  const [storeLng, storeLat] = store.location.coordinates;
  const ranked = eligible
    .map((r) => {
      const distKm =
        haversineMeters(storeLat, storeLng, r.location.coordinates[1], r.location.coordinates[0]) / 1000;
      return { rider: r, distKm };
    })
    .sort((a, b) => {
      if (Math.abs(a.distKm - b.distKm) > 0.3) return a.distKm - b.distKm;
      return (b.rider.acceptanceRate || 100) - (a.rider.acceptanceRate || 100);
    });

  const chosen = ranked[0];
  const dropDistKm =
    haversineMeters(storeLat, storeLng, order.deliveryAddress.lat, order.deliveryAddress.lng) / 1000;
  const payout = Math.round(cfg.payout.base + dropDistKm * cfg.payout.perKm);
  const expiresAt = new Date(Date.now() + cfg.offerTtlSeconds * 1000);

  const offer = await RiderOffer.create({
    orderId: order._id,
    riderId: chosen.rider._id,
    status: 'pending',
    expiresAt,
    payout,
    distanceToStoreKm: Number(chosen.distKm.toFixed(2)),
    round,
  });

  order.dispatchRounds = round;
  order.dispatchFailed = false;
  await order.save();

  scheduleOfferExpiry(offer.id, expiresAt);

  getIO()
    ?.to(`rider:${chosen.rider._id.toString()}`)
    .emit('order:offer', {
      offerId: offer.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      storeName: store.name,
      storeAddress: store.address,
      storeLocation: { lat: storeLat, lng: storeLng },
      distanceToStoreKm: offer.distanceToStoreKm,
      dropArea: order.deliveryAddress.street || order.deliveryAddress.city,
      itemCount: order.items.reduce((s, i) => s + i.qty, 0),
      paymentMode: order.paymentMode,
      codAmount: order.paymentMode === 'cod' ? order.bill.grandTotal : 0,
      payoutEstimate: payout,
      expiresAt: expiresAt.toISOString(),
    });

  sendPushToRider(chosen.rider._id.toString(), {
    title: `New delivery offer #${order.orderNumber}`,
    body: `Pickup at ${store.name} • Est. payout ₹${payout}`,
    orderId: order.id,
    offerId: offer.id,
  }).catch(() => {});

  return { offered: true };
}

let sweeperInterval: NodeJS.Timeout | null = null;

export function bootRiderSchedulers(): void {
  if (sweeperInterval) return;

  // Reschedule pending offers on boot
  RiderOffer.find({ status: 'pending' })
    .lean()
    .then((offers) => {
      for (const o of offers) {
        scheduleOfferExpiry(o._id.toString(), new Date(o.expiresAt));
      }
    })
    .catch((err) => console.error('Failed to reschedule rider offers:', err));

  // Presence sweeper every 30s + retry dispatch_failed orders
  sweeperInterval = setInterval(async () => {
    try {
      if (mongoose.connection.readyState !== 1) return;
      const staleTime = new Date(Date.now() - 2 * 60 * 1000);

      // Mark idle riders with stale heartbeat offline
      await Rider.updateMany(
        {
          isOnline: true,
          onDeliveryOrderId: { $in: [null, undefined] },
          lastHeartbeatAt: { $lt: staleTime },
        },
        { $set: { isOnline: false, availability: 'offline' } }
      );

      // Alert admin for riders on active delivery with stale heartbeat
      const staleActive = await Rider.find({
        isOnline: true,
        onDeliveryOrderId: { $ne: null },
        lastHeartbeatAt: { $lt: staleTime },
      })
        .select('name riderCode onDeliveryOrderId')
        .lean();

      for (const r of staleActive) {
        getIO()?.to('admin').emit('rider:stale_alert', {
          riderId: r._id.toString(),
          name: r.name,
          orderId: r.onDeliveryOrderId?.toString(),
        });
      }

      // Retry dispatch_failed orders
      const failedOrders = await Order.find({ status: 'packed', dispatchFailed: true, riderId: null })
        .select('_id')
        .limit(5)
        .lean();
      for (const fo of failedOrders) {
        await Order.updateOne({ _id: fo._id }, { $set: { dispatchRounds: 0, dispatchFailed: false } });
        await dispatchOrderToNextRider(fo._id.toString());
      }
    } catch (err) {
      console.error('Rider presence sweeper error:', err);
    }
  }, 30_000);
}
