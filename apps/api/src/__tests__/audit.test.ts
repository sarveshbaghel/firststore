import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { Franchise } from '../models/Franchise';
import { Store } from '../models/Store';
import { Category, Product } from '../models/Catalogue';
import { InventoryItem } from '../models/InventoryItem';
import { Customer } from '../models/Customer';
import { StaffUser } from '../models/StaffUser';
import { Rider } from '../models/Rider';
import { CodLedgerEntry } from '../models/RiderOps';

let mongoServer: MongoMemoryServer;
const app = createApp();

let storeAId = '';
let storeBId = '';
let prod1Id = '';
let prod2Id = '';
let cust1Token = '';
let cust2Token = '';
let partnerAToken = '';
let staffBId = '';
let riderId = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());

  const franchise = await Franchise.create({
    franchiseCode: 'FRN-AUD-01',
    ownerName: 'Audit Owner',
    phone: '9611111111',
    email: 'auditowner@firststore.in',
    businessName: 'Audit Store LLP',
    businessType: 'proprietorship',
    city: 'Jaipur',
    region: 'Rajasthan',
    pan: 'ABCDE9999F',
    status: 'active',
  });

  const [storeA, storeB] = await Store.create([
    {
      franchiseId: franchise._id,
      name: 'Store A',
      code: 'STR-AUD-A',
      address: 'Addr A',
      city: 'Jaipur',
      region: 'Rajasthan',
      location: { type: 'Point', coordinates: [75.8, 26.8] },
      status: 'open',
    },
    {
      franchiseId: franchise._id,
      name: 'Store B',
      code: 'STR-AUD-B',
      address: 'Addr B',
      city: 'Jaipur',
      region: 'Rajasthan',
      location: { type: 'Point', coordinates: [75.85, 26.85] },
      status: 'open',
    },
  ]);
  storeAId = storeA.id;
  storeBId = storeB.id;

  const cat = await Category.create({ name: 'Dairy', nameHi: 'डेयरी', slug: 'dairy-aud', level: 1 });
  const [p1, p2] = await Product.create([
    {
      sku: 'AUD-SKU-1',
      barcode: '8900000000011',
      name: 'Last Milk',
      nameHi: 'दूध',
      brand: 'Amul',
      categoryId: cat._id,
      packSize: '1L',
      unit: 'L',
      mrp: 130,
      sellingPrice: 120,
      gstPercent: 0,
      status: 'active',
    },
    {
      sku: 'AUD-SKU-2',
      barcode: '8900000000012',
      name: 'Zero Bread',
      nameHi: 'ब्रेड',
      brand: 'Harvest',
      categoryId: cat._id,
      packSize: '400g',
      unit: 'g',
      mrp: 45,
      sellingPrice: 40,
      gstPercent: 0,
      status: 'active',
    },
  ]);
  prod1Id = p1.id;
  prod2Id = p2.id;

  await InventoryItem.create([
    { storeId: storeA._id, productId: p1._id, onHand: 1, reserved: 0, isAvailable: true },
    { storeId: storeA._id, productId: p2._id, onHand: 0, reserved: 0, isAvailable: true },
  ]);

  const [c1, c2] = await Customer.create([
    { name: 'Cust 1', phone: '9811111111', city: 'Jaipur', referralCode: 'AUDC01' },
    { name: 'Cust 2', phone: '9811111112', city: 'Jaipur', referralCode: 'AUDC02' },
  ]);
  cust1Token = jwt.sign({ id: c1.id, phone: c1.phone, name: c1.name, type: 'customer' }, env.JWT_ACCESS_SECRET);
  cust2Token = jwt.sign({ id: c2.id, phone: c2.phone, name: c2.name, type: 'customer' }, env.JWT_ACCESS_SECRET);

  const pinHash = await bcrypt.hash('1234', 10);
  const [staffA, staffB] = await StaffUser.create([
    {
      name: 'Manager A',
      phone: '9611111112',
      role: 'store_manager',
      franchiseId: franchise._id,
      storeIds: [storeA._id],
      pinHash,
      isActive: true,
    },
    {
      name: 'Picker B',
      phone: '9611111113',
      role: 'picker',
      franchiseId: franchise._id,
      storeIds: [storeB._id],
      pinHash,
      isActive: true,
    },
  ]);
  staffBId = staffB.id;
  partnerAToken = jwt.sign(
    {
      id: staffA.id,
      phone: staffA.phone,
      name: staffA.name,
      role: staffA.role,
      franchiseId: franchise.id,
      storeIds: [storeA.id],
      type: 'partner',
    },
    env.JWT_ACCESS_SECRET
  );

  const rider = await Rider.create({
    riderCode: 'RDR-AUD-1',
    name: 'Audit Rider',
    phone: '9711111111',
    city: 'Jaipur',
    status: 'approved',
    cashHeld: 500,
  });
  riderId = rider.id;
}, 300_000);

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) await mongoServer.stop();
});

describe('Full Audit Security, Ownership & Concurrency Verification', () => {
  it('returns 400 INVALID_ID for malformed ObjectIds instead of 500', async () => {
    const res = await request(app)
      .get('/v1/customer/orders/not-a-valid-object-id')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_ID');
  });

  it('safely handles special regex characters in search query', async () => {
    const res = await request(app).get('/v1/catalogue/products?search=(broken[');
    expect(res.status).toBe(200);
  });

  it('enforces store ownership on partner staff toggle and customer order ownership', async () => {
    const crossStoreToggle = await request(app)
      .patch(`/v1/partner/staff/${staffBId}/toggle`)
      .set('Authorization', `Bearer ${partnerAToken}`);
    expect(crossStoreToggle.status).toBe(403);
  });

  it('prevents double COD deposit confirmation under concurrent requests', async () => {
    const reqEntry = await CodLedgerEntry.create({
      riderId,
      type: 'deposit_requested',
      depositStatus: 'pending',
      amount: 300,
      balanceAfter: 500,
      depositedTo: 'Store A',
    });

    const [r1, r2] = await Promise.all([
      request(app)
        .post(`/v1/partner/cod-deposits/${reqEntry.id}/confirm`)
        .set('Authorization', `Bearer ${partnerAToken}`),
      request(app)
        .post(`/v1/partner/cod-deposits/${reqEntry.id}/confirm`)
        .set('Authorization', `Bearer ${partnerAToken}`),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);

    const updatedRider = await Rider.findById(riderId).lean();
    expect(updatedRider?.cashHeld).toBe(200); // Subtracted only once!
  });

  it('rolls back partial stock reservation on multi-item failure and prevents overselling last item concurrently', async () => {
    // 1) Order with item 1 (in stock=1) + item 2 (out of stock=0) must roll back item 1's reservation!
    const failOrder = await request(app)
      .post('/v1/customer/orders')
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', 'audit-rollback-1')
      .send({
        storeId: storeAId,
        deliveryAddress: { house: '1', city: 'Jaipur', lat: 26.8, lng: 75.8 },
        items: [
          { productId: prod1Id, qty: 1 },
          { productId: prod2Id, qty: 1 },
        ],
        paymentMode: 'cod',
      });
    expect(failOrder.status).toBe(409);

    const invAfterRollback = await InventoryItem.findOne({ storeId: storeAId, productId: prod1Id }).lean();
    expect(invAfterRollback?.reserved).toBe(0);

    // 2) Two concurrent orders for the last 1 unit of prod1: exactly one wins!
    const payload = {
      storeId: storeAId,
      deliveryAddress: { house: '1', city: 'Jaipur', lat: 26.8, lng: 75.8 },
      items: [{ productId: prod1Id, qty: 1 }],
      paymentMode: 'cod',
    };
    const [o1, o2] = await Promise.all([
      request(app)
        .post('/v1/customer/orders')
        .set('Authorization', `Bearer ${cust1Token}`)
        .set('Idempotency-Key', 'audit-race-1')
        .send(payload),
      request(app)
        .post('/v1/customer/orders')
        .set('Authorization', `Bearer ${cust2Token}`)
        .set('Idempotency-Key', 'audit-race-2')
        .send(payload),
    ]);
    expect([o1.status, o2.status].sort()).toEqual([201, 409]);

    const winnerOrderId = o1.status === 201 ? o1.body.order._id : o2.body.order._id;
    const loserToken = o1.status === 201 ? cust2Token : cust1Token;

    // Cross-customer order read is blocked (404)
    const crossRead = await request(app)
      .get(`/v1/customer/orders/${winnerOrderId}`)
      .set('Authorization', `Bearer ${loserToken}`);
    expect(crossRead.status).toBe(404);
  });
});
