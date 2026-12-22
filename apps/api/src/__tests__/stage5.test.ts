import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { env } from '../config/env';
import { AdminUser } from '../models/AdminUser';
import { Franchise } from '../models/Franchise';
import { Store } from '../models/Store';
import { Category, Product } from '../models/Catalogue';
import { Customer } from '../models/Customer';
import { Order } from '../models/Order';

let mongoServer: MongoMemoryServer;
const app = createApp();

let adminToken = '';
let cust1Token = '';
let cust2Token = '';
let cust1Id = '';
let storeId = '';
let prodId = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());

  const hash = await bcrypt.hash('FirstStore@2026', 10);
  await AdminUser.create({
    email: 'st5admin@firststore.in',
    name: 'St5 Admin',
    phone: '9876543255',
    role: 'super_admin',
    status: 'active',
    mustChangePassword: false,
    passwordHash: hash,
  });
  const l1 = await request(app).post('/v1/auth/login').send({ email: 'st5admin@firststore.in', password: 'FirstStore@2026' });
  const v1 = await request(app).post('/v1/auth/verify-otp').send({ challengeToken: l1.body.challengeToken, otp: l1.body.devOtp });
  adminToken = v1.body.accessToken;

  const franchise = await Franchise.create({
    franchiseCode: 'FRN-ST5-1',
    ownerName: 'St5 Owner',
    phone: '9655555551',
    email: 'st5@firststore.in',
    businessName: 'St5 LLP',
    businessType: 'proprietorship',
    city: 'Jaipur',
    region: 'Rajasthan',
    pan: 'ABCDE5555F',
    status: 'active',
  });
  const store = await Store.create({
    franchiseId: franchise._id,
    name: 'St5 Store',
    code: 'STR-ST5-1',
    address: 'Addr',
    city: 'Jaipur',
    region: 'Rajasthan',
    location: { type: 'Point', coordinates: [75.8, 26.8] },
    status: 'open',
  });
  storeId = store.id;

  const cat = await Category.create({ name: 'Fresh', nameHi: 'ताज़ा', slug: 'fresh-st5', level: 1 });
  const prod = await Product.create({
    sku: 'ST5-SKU-1',
    barcode: '8900000000051',
    name: 'Mango',
    nameHi: 'आम',
    brand: 'Farm',
    categoryId: cat._id,
    packSize: '1kg',
    unit: 'kg',
    mrp: 150,
    sellingPrice: 120,
    gstPercent: 0,
    status: 'active',
  });
  prodId = prod.id;

  const [c1, c2] = await Customer.create([
    { name: 'Cust One', phone: '9855555551', city: 'Jaipur', referralCode: 'REFST5A' },
    { name: 'Cust Two', phone: '9855555552', city: 'Jaipur', referralCode: 'REFST5B' },
  ]);
  cust1Id = c1.id;
  cust1Token = jwt.sign({ id: c1.id, phone: c1.phone, name: c1.name, type: 'customer' }, env.JWT_ACCESS_SECRET);
  cust2Token = jwt.sign({ id: c2.id, phone: c2.phone, name: c2.name, type: 'customer' }, env.JWT_ACCESS_SECRET);
}, 300_000);

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) await mongoServer.stop();
});

describe('Stage 5 Growth Features & Fraud Scoring', () => {
  it('supports product reviews, delivery slots, referral bonus & membership', async () => {
    const rev = await request(app)
      .post(`/v1/customer/products/${prodId}/reviews`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ rating: 5, comment: 'Very fresh!' });
    expect(rev.status).toBe(201);

    const revList = await request(app).get(`/v1/customer/products/${prodId}/reviews`);
    expect(revList.status).toBe(200);
    expect(revList.body.avgRating).toBe(5);

    const slots = await request(app).get('/v1/customer/delivery-slots');
    expect(slots.status).toBe(200);
    expect(slots.body.slots.length).toBeGreaterThanOrEqual(3);

    const refRes = await request(app)
      .post('/v1/customer/referral/apply')
      .set('Authorization', `Bearer ${cust2Token}`)
      .send({ code: 'REFST5A' });
    expect(refRes.status).toBe(200);
    expect(refRes.body.bonus).toBe(50);

    const memRes = await request(app)
      .post('/v1/customer/membership/subscribe')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(memRes.status).toBe(200);
    expect(memRes.body.membership.plan).toBe('plus');
  });

  it('calculates fraud score & blocks COD after 3 COD refusals', async () => {
    for (let i = 1; i <= 3; i++) {
      await Order.create({
        orderNumber: `ORD-REF-${i}`,
        customerId: cust1Id,
        customerName: 'Cust One',
        customerPhone: '9855555551',
        storeId,
        deliveryAddress: { house: '1', city: 'Jaipur', lat: 26.8, lng: 75.8 },
        items: [],
        bill: { itemTotal: 120, grandTotal: 120 },
        paymentMode: 'cod',
        status: 'delivery_failed',
        deliveryFailure: { reason: 'customer_refused', note: 'Refused', at: new Date() },
        handoverCode: '1111',
        deliveryOtp: '2222',
        etaAt: new Date(),
      });
    }

    const fraud = await request(app)
      .get(`/v1/customers/${cust1Id}/fraud-score`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(fraud.status).toBe(200);
    expect(fraud.body.codRefusals).toBe(3);
    expect(fraud.body.riskTier).toBe('high');

    const codBlocked = await request(app)
      .post('/v1/customer/orders')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({
        storeId,
        deliveryAddress: { house: '1', city: 'Jaipur', lat: 26.8, lng: 75.8 },
        items: [{ productId: prodId, qty: 1 }],
        paymentMode: 'cod',
      });
    expect(codBlocked.status).toBe(403);
    expect(codBlocked.body.message).toMatch(/COD disabled/i);
  });
});
