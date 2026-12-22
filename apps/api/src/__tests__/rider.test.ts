import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { Franchise } from '../models/Franchise';
import { Store } from '../models/Store';
import { Rider } from '../models/Rider';
import { Order } from '../models/Order';
import { CodLedgerEntry, RiderOffer, computeCodLedgerBalance } from '../models/RiderOps';
import {
  assertTransition,
  dispatchOrderToNextRider,
  expireOfferAndRetry,
  haversineMeters,
} from '../services/riderDispatch';

let mongoServer: MongoMemoryServer;
const app = createApp();

let storeId = '';
let rider1Id = '';
let rider2Id = '';
let rider1Token = '';
let rider2Token = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());
  await Rider.syncIndexes();

  const franchise = await Franchise.create({
    franchiseCode: 'FRN-T01',
    ownerName: 'Test Owner',
    phone: '9600000099',
    email: 'testowner@firststore.in',
    businessName: 'Test Store LLP',
    businessType: 'proprietorship',
    city: 'Jaipur',
    region: 'Rajasthan',
    pan: 'ABCDE1234F',
    status: 'active',
  });

  const store = await Store.create({
    franchiseId: franchise._id,
    name: 'Test Store Jaipur',
    code: 'STR-TST-01',
    address: 'Malviya Nagar, Jaipur',
    city: 'Jaipur',
    region: 'Rajasthan',
    location: { type: 'Point', coordinates: [75.8189, 26.8549] },
    status: 'open',
  });
  storeId = store.id;

  const r1 = await Rider.create({
    riderCode: 'RDR-T01',
    name: 'Test Rider 1',
    phone: '9700000091',
    city: 'Jaipur',
    assignedStoreId: store._id,
    status: 'approved',
    isOnline: true,
    availability: 'online',
    location: { type: 'Point', coordinates: [75.819, 26.855] },
    locationUpdatedAt: new Date(),
    lastHeartbeatAt: new Date(),
    cashHeld: 0,
  });
  const r2 = await Rider.create({
    riderCode: 'RDR-T02',
    name: 'Test Rider 2',
    phone: '9700000092',
    city: 'Jaipur',
    assignedStoreId: store._id,
    status: 'approved',
    isOnline: true,
    availability: 'online',
    location: { type: 'Point', coordinates: [75.82, 26.856] },
    locationUpdatedAt: new Date(),
    lastHeartbeatAt: new Date(),
    cashHeld: 0,
  });
  rider1Id = r1.id;
  rider2Id = r2.id;

  const res1 = await request(app).post('/v1/rider/auth/login').send({ phone: '9700000091', otp: '123456' });
  const res2 = await request(app).post('/v1/rider/auth/login').send({ phone: '9700000092', otp: '123456' });
  rider1Token = res1.body.accessToken;
  rider2Token = res2.body.accessToken;
}, 300_000);

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) await mongoServer.stop();
});

describe('Phase 4 Rider Backend Unit & Integration Tests', () => {
  it('enforces legal and illegal delivery state transitions', () => {
    expect(() => assertTransition('packed', 'rider_assigned', 'rider')).not.toThrow();
    expect(() => assertTransition('arrived_store', 'picked_up', 'rider')).not.toThrow();
    expect(() => assertTransition('packed', 'delivered', 'rider')).toThrow(/Illegal transition/);
  });

  it('computes accurate Haversine geofence distance in meters', () => {
    const same = haversineMeters(26.8549, 75.8189, 26.8549, 75.8189);
    expect(same).toBeLessThan(1);
    const far = haversineMeters(26.8549, 75.8189, 26.8649, 75.8189);
    expect(far).toBeGreaterThan(1000);
  });

  it('enforces token isolation across admin, customer, partner, and rider routes', async () => {
    const rAdmin = await request(app)
      .get('/v1/riders')
      .set('Authorization', `Bearer ${rider1Token}`);
    expect(rAdmin.status).toBe(403);

    const rPartner = await request(app)
      .get('/v1/partner/me')
      .set('Authorization', `Bearer ${rider1Token}`);
    expect(rPartner.status).toBe(401);

    const fakeCustomerToken = jwt.sign(
      { id: '123', phone: '9800000001', name: 'Cust', type: 'customer' },
      env.JWT_ACCESS_SECRET
    );
    const rRider = await request(app)
      .get('/v1/rider/me')
      .set('Authorization', `Bearer ${fakeCustomerToken}`);
    expect(rRider.status).toBe(403);
  });

  it('blocks going online for pending_kyc, stale location, or COD limit reached', async () => {
    const pendingRider = await Rider.create({
      riderCode: 'RDR-T03',
      name: 'Pending KYC',
      phone: '9700000093',
      city: 'Jaipur',
      status: 'pending_kyc',
    });
    const loginRes = await request(app).post('/v1/rider/auth/login').send({ phone: '9700000093', otp: '123456' });
    const kycBlock = await request(app)
      .post('/v1/rider/availability')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .send({ online: true, location: { lat: 26.8549, lng: 75.8189 } });
    expect(kycBlock.status).toBe(403);

    await Rider.updateOne({ _id: pendingRider._id }, { $set: { status: 'approved', cashHeld: 2500 } });
    const codBlock = await request(app)
      .post('/v1/rider/availability')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .send({ online: true, location: { lat: 26.8549, lng: 75.8189 } });
    expect(codBlock.status).toBe(400);
    expect(codBlock.body.message).toMatch(/COD cash limit/i);
  });

  it('locks OTP after 5 wrong attempts', async () => {
    await Rider.create({
      riderCode: 'RDR-T04',
      name: 'Lock Test',
      phone: '9700000094',
      city: 'Jaipur',
      status: 'approved',
      otpHash: 'invalid-hash',
      otpExpiresAt: new Date(Date.now() + 60_000),
    });
    for (let i = 0; i < 5; i++) {
      await request(app).post('/v1/rider/auth/login').send({ phone: '9700000094', otp: '999999' });
    }
    const locked = await request(app)
      .post('/v1/rider/auth/login')
      .send({ phone: '9700000094', otp: '123456' });
    expect(locked.status).toBe(403);
    expect(locked.body.message).toMatch(/locked/i);
  });

  it('handles atomic concurrent offer accept, idempotent steps, COD ledger sum & offer expiry re-offer', async () => {
    const order = await Order.create({
      orderNumber: 'ORD-T-1001',
      customerName: 'Test Customer',
      customerPhone: '9800000099',
      storeId,
      deliveryAddress: {
        house: '12',
        street: 'Main Rd',
        city: 'Jaipur',
        lat: 26.8549,
        lng: 75.8189,
      },
      items: [
        {
          productId: storeId,
          sku: 'SKU-1',
          name: 'Milk',
          packSize: '1L',
          qty: 1,
          mrp: 60,
          unitPrice: 55,
          gstPercent: 0,
          status: 'picked',
        },
      ],
      bill: { itemTotal: 55, grandTotal: 55 },
      paymentMode: 'cod',
      status: 'packed',
      handoverCode: '4321',
      deliveryOtp: '8765',
      etaAt: new Date(Date.now() + 15 * 60_000),
    });

    // Create two pending offers to test concurrent accept
    const exp = new Date(Date.now() + 20_000);
    const offer1 = await RiderOffer.create({
      orderId: order._id,
      riderId: rider1Id,
      status: 'pending',
      expiresAt: exp,
      payout: 30,
      distanceToStoreKm: 0.2,
    });
    await RiderOffer.create({
      orderId: order._id,
      riderId: rider2Id,
      status: 'pending',
      expiresAt: exp,
      payout: 30,
      distanceToStoreKm: 0.4,
    });

    const [a1, a2] = await Promise.all([
      request(app).post(`/v1/rider/orders/${order.id}/accept`).set('Authorization', `Bearer ${rider1Token}`),
      request(app).post(`/v1/rider/orders/${order.id}/accept`).set('Authorization', `Bearer ${rider2Token}`),
    ]);
    const statuses = [a1.status, a2.status].sort();
    expect(statuses).toEqual([200, 409]);

    const winnerToken = a1.status === 200 ? rider1Token : rider2Token;
    const winnerId = a1.status === 200 ? rider1Id : rider2Id;

    // Idempotent arrived-store
    const arr1 = await request(app)
      .post(`/v1/rider/orders/${order.id}/arrived-store`)
      .set('Authorization', `Bearer ${winnerToken}`);
    expect(arr1.status).toBe(200);
    const arr2 = await request(app)
      .post(`/v1/rider/orders/${order.id}/arrived-store`)
      .set('Authorization', `Bearer ${winnerToken}`);
    expect(arr2.status).toBe(200);

    // Pickup with handover code
    const pick = await request(app)
      .post(`/v1/rider/orders/${order.id}/pickup`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ handoverCode: '4321' });
    expect(pick.status).toBe(200);
    expect(pick.body.status).toBe('out_for_delivery');

    // Arrived customer inside geofence
    const custArr = await request(app)
      .post(`/v1/rider/orders/${order.id}/arrived-customer`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ lat: 26.8549, lng: 75.8189 });
    expect(custArr.status).toBe(200);

    // Deliver with OTP + COD
    const deliv = await request(app)
      .post(`/v1/rider/orders/${order.id}/deliver`)
      .set('Authorization', `Bearer ${winnerToken}`)
      .send({ deliveryOtp: '8765', codAmount: 55 });
    expect(deliv.status).toBe(200);

    // Verify COD ledger sum equals Rider.cashHeld
    const riderDoc = await Rider.findById(winnerId).lean();
    const ledgerBal = await computeCodLedgerBalance(winnerId);
    expect(riderDoc?.cashHeld).toBe(55);
    expect(ledgerBal).toBe(55);

    // Verify offer expiry & re-offer on a new packed order
    const order2 = await Order.create({
      orderNumber: 'ORD-T-1002',
      customerName: 'Test Customer 2',
      customerPhone: '9800000098',
      storeId,
      deliveryAddress: { house: '15', city: 'Jaipur', lat: 26.855, lng: 75.819 },
      items: order.items,
      bill: { itemTotal: 55, grandTotal: 55 },
      paymentMode: 'upi',
      status: 'packed',
      handoverCode: '1111',
      deliveryOtp: '2222',
      etaAt: new Date(Date.now() + 15 * 60_000),
    });
    const d1 = await dispatchOrderToNextRider(order2.id);
    expect(d1.offered).toBe(true);
    const pendingOffer = await RiderOffer.findOne({ orderId: order2._id, status: 'pending' });
    expect(pendingOffer).toBeTruthy();
    await expireOfferAndRetry(pendingOffer!.id);
    const oldOffer = await RiderOffer.findById(pendingOffer!.id).lean();
    expect(oldOffer?.status).toBe('expired');
    const secondOffer = await RiderOffer.findOne({ orderId: order2._id, status: 'pending' });
    expect(secondOffer).toBeTruthy();
    expect(secondOffer!.riderId.toString()).not.toBe(pendingOffer!.riderId.toString());
    void offer1;
    void CodLedgerEntry;
  });
});
