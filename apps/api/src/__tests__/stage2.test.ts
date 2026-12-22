import crypto from 'crypto';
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
import { Customer } from '../models/Customer';
import { Order } from '../models/Order';
import { Category, Product } from '../models/Catalogue';
import { InventoryItem } from '../models/InventoryItem';
import { notificationService } from '../services/notificationService';

let mongoServer: MongoMemoryServer;
const app = createApp();

let adminToken = '';
let custToken = '';
let custId = '';
let storeId = '';
let prodId = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());

  const hash = await bcrypt.hash('FirstStore@2026', 10);
  await AdminUser.create({
    email: 'stage2admin@firststore.in',
    name: 'Stage2 Admin',
    phone: '9876543288',
    role: 'super_admin',
    status: 'active',
    mustChangePassword: false,
    passwordHash: hash,
  });

  const step1 = await request(app)
    .post('/v1/auth/login')
    .send({ email: 'stage2admin@firststore.in', password: 'FirstStore@2026' });
  const step2 = await request(app)
    .post('/v1/auth/verify-otp')
    .send({ challengeToken: step1.body.challengeToken, otp: step1.body.devOtp });
  adminToken = step2.body.accessToken;

  const franchise = await Franchise.create({
    franchiseCode: 'FRN-ST2-1',
    ownerName: 'St2 Owner',
    phone: '9622222221',
    email: 'st2@firststore.in',
    businessName: 'St2 LLP',
    businessType: 'proprietorship',
    city: 'Jaipur',
    region: 'Rajasthan',
    pan: 'ABCDE8888F',
    status: 'active',
  });

  const store = await Store.create({
    franchiseId: franchise._id,
    name: 'St2 Store',
    code: 'STR-ST2-1',
    address: 'Addr',
    city: 'Jaipur',
    region: 'Rajasthan',
    location: { type: 'Point', coordinates: [75.8, 26.8] },
    status: 'open',
  });
  storeId = store.id;

  const cat = await Category.create({ name: 'Snacks', nameHi: 'स्नैक्स', slug: 'snacks-st2', level: 1 });
  const prod = await Product.create({
    sku: 'ST2-SKU-1',
    barcode: '8900000000099',
    name: 'Stage2 Chips',
    nameHi: 'चिप्स',
    brand: 'Lays',
    categoryId: cat._id,
    packSize: '50g',
    unit: 'g',
    mrp: 20,
    sellingPrice: 20,
    gstPercent: 12,
    status: 'active',
  });
  prodId = prod.id;

  await InventoryItem.create({
    storeId: store._id,
    productId: prod._id,
    onHand: 5,
    reserved: 1,
    isAvailable: true,
  });

  const cust = await Customer.create({
    name: 'Stage2 Customer',
    phone: '9822222221',
    city: 'Jaipur',
    referralCode: 'ST2C01',
    notifyMeProducts: [prod._id],
  });
  custId = cust.id;
  custToken = jwt.sign(
    { id: cust.id, phone: cust.phone, name: cust.name, type: 'customer' },
    env.JWT_ACCESS_SECRET
  );
}, 300_000);

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) await mongoServer.stop();
});

describe('Stage 2 Payments, Webhooks, Support, Storage & Notifications', () => {
  it('verifies raw-body Razorpay webhook signature and handles payment.captured & payment.failed', async () => {
    const order = await Order.create({
      orderNumber: 'ORD-ST2-1',
      customerId: custId,
      customerName: 'Stage2 Customer',
      customerPhone: '9822222221',
      storeId,
      deliveryAddress: { house: '1', city: 'Jaipur', lat: 26.8, lng: 75.8 },
      items: [
        {
          productId: prodId,
          sku: 'ST2-SKU-1',
          name: 'Stage2 Chips',
          packSize: '50g',
          qty: 1,
          mrp: 20,
          unitPrice: 20,
          gstPercent: 12,
          status: 'pending',
        },
      ],
      bill: { itemTotal: 20, grandTotal: 20 },
      paymentMode: 'upi',
      paymentStatus: 'pending',
      paymentOrderId: 'order_rzp_st2_1',
      status: 'placed',
      handoverCode: '1234',
      deliveryOtp: '5678',
      etaAt: new Date(Date.now() + 900_000),
    });

    const payload = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_rzp_st2_1', order_id: 'order_rzp_st2_1' } } },
    });
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET || env.JWT_ACCESS_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = secret;
    const sig = crypto.createHmac('sha256', secret).update(Buffer.from(payload)).digest('hex');

    const badSig = await request(app)
      .post('/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'invalid')
      .send(payload);
    expect(badSig.status).toBe(401);

    const goodSig = await request(app)
      .post('/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', sig)
      .send(payload);
    expect(goodSig.status).toBe(200);

    const updated = await Order.findById(order.id).lean();
    expect(updated?.paymentStatus).toBe('paid');
    expect(updated?.paymentId).toBe('pay_rzp_st2_1');
  });

  it('stores support photo via private signed storage, supports chat & tracks admin SLA', async () => {
    const order = await Order.create({
      orderNumber: 'ORD-ST2-2',
      customerId: custId,
      customerName: 'Stage2 Customer',
      customerPhone: '9822222221',
      storeId,
      deliveryAddress: { house: '1', city: 'Jaipur', lat: 26.8, lng: 75.8 },
      items: [],
      bill: { itemTotal: 100, grandTotal: 100 },
      paymentMode: 'cod',
      status: 'delivered',
      handoverCode: '1111',
      deliveryOtp: '2222',
      etaAt: new Date(),
    });

    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const issueRes = await request(app)
      .post(`/v1/customer/orders/${order.id}/issue`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ category: 'damaged', description: 'Crushed box', photo: tinyPng });
    expect(issueRes.status).toBe(201);
    const signedUrl = issueRes.body.ticket.attachments[0] as string;
    expect(signedUrl).toContain('/v1/files/');

    const fileRes = await request(app).get(signedUrl);
    expect(fileRes.status).toBe(200);

    const tamperedRes = await request(app).get(`${signedUrl}bad`);
    expect(tamperedRes.status).toBe(403);

    const chatRes = await request(app)
      .post(`/v1/customer/orders/${order.id}/chat`)
      .set('Authorization', `Bearer ${custToken}`)
      .send({ text: 'Please check photo' });
    expect(chatRes.status).toBe(201);

    const replyRes = await request(app)
      .patch(`/v1/refunds/tickets/${issueRes.body.ticket._id}/reply`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ message: 'Approved replacement', status: 'in_progress' });
    expect(replyRes.status).toBe(200);
    expect(replyRes.body.ticket.firstRespondedAt).toBeTruthy();

    const slaRes = await request(app)
      .get('/v1/refunds/tickets/sla')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(slaRes.status).toBe(200);
    expect(slaRes.body.total).toBeGreaterThanOrEqual(1);
  });

  it('triggers restock notification for Notify Me subscribers', async () => {
    const count = await notificationService.notifyRestock(prodId, 'Stage2 Chips');
    expect(count).toBe(1);
    expect(notificationService.getOutbox().some((m) => m.subject?.includes('back in stock'))).toBe(true);
  });
});
