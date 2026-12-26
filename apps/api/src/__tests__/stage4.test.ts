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
import { InventoryItem } from '../models/InventoryItem';
import { Customer } from '../models/Customer';
import { Rider } from '../models/Rider';
import { StaffUser } from '../models/StaffUser';
import { Order } from '../models/Order';

let mongoServer: MongoMemoryServer;
const app = createApp();

let adminToken = '';
let partnerToken = '';
let custToken = '';
let custId = '';
let storeId = '';
let foodProdId = '';
let nonFoodProdId = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());
  await Rider.init();

  const hash = await bcrypt.hash('FirstStore@2026', 10);
  await AdminUser.create({
    email: 'st4admin@firststore.in',
    name: 'St4 Admin',
    phone: '9876543266',
    role: 'super_admin',
    status: 'active',
    mustChangePassword: false,
    passwordHash: hash,
  });

  const l1 = await request(app).post('/v1/auth/login').send({ email: 'st4admin@firststore.in', password: 'FirstStore@2026' });
  const v1 = await request(app).post('/v1/auth/verify-otp').send({ challengeToken: l1.body.challengeToken, otp: l1.body.devOtp });
  adminToken = v1.body.accessToken;

  const franchise = await Franchise.create({
    franchiseCode: 'FRN-ST4-1',
    ownerName: 'St4 Owner',
    phone: '9644444441',
    email: 'st4@firststore.in',
    businessName: 'St4 Retail LLP',
    businessType: 'proprietorship',
    city: 'Jaipur',
    region: 'Rajasthan',
    pan: 'ABCDE6666F',
    gstNumber: '08ABCDE6666F1Z5',
    fssaiNumber: '12226000000001',
    status: 'active',
  });

  const store = await Store.create({
    franchiseId: franchise._id,
    name: 'St4 Store',
    code: 'STR-ST4-1',
    address: 'Addr',
    city: 'Jaipur',
    region: 'Rajasthan',
    location: { type: 'Point', coordinates: [75.8, 26.8] },
    status: 'open',
  });
  storeId = store.id;

  const cat = await Category.create({ name: 'Mixed', nameHi: 'मिक्स', slug: 'mixed-st4', level: 1 });
  const [pFood, pNonFood] = await Product.create([
    {
      sku: 'ST4-FOOD-1',
      barcode: '8900000000041',
      name: 'Near Expiry Milk',
      nameHi: 'दूध',
      brand: 'Amul',
      categoryId: cat._id,
      packSize: '1L',
      unit: 'L',
      mrp: 60,
      sellingPrice: 50,
      lowestPrice30d: 48,
      gstPercent: 0,
      isFood: true,
      shelfLifeDays: 100,
      status: 'active',
    },
    {
      sku: 'ST4-CLEAN-1',
      barcode: '8900000000042',
      name: 'Dish Soap',
      nameHi: 'साबुन',
      brand: 'Vim',
      categoryId: cat._id,
      packSize: '500ml',
      unit: 'ml',
      mrp: 100,
      sellingPrice: 90,
      gstPercent: 18,
      isFood: false,
      status: 'active',
    },
  ]);
  foodProdId = pFood.id;
  nonFoodProdId = pNonFood.id;

  await InventoryItem.create([
    {
      storeId: store._id,
      productId: pFood._id,
      onHand: 5,
      reserved: 0,
      expiryDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000), // Only 10 days left (< 45d)!
      isAvailable: true,
    },
    {
      storeId: store._id,
      productId: pNonFood._id,
      onHand: 5,
      reserved: 0,
      isAvailable: true,
    },
  ]);

  const pinHash = await bcrypt.hash('1234', 10);
  const owner = await StaffUser.create({
    name: 'St4 Partner',
    phone: '9644444442',
    role: 'owner',
    franchiseId: franchise._id,
    storeIds: [store._id],
    pinHash,
    isActive: true,
  });
  partnerToken = jwt.sign(
    {
      id: owner.id,
      phone: owner.phone,
      name: owner.name,
      role: owner.role,
      franchiseId: franchise.id,
      storeIds: [store.id],
      type: 'partner',
    },
    env.JWT_ACCESS_SECRET
  );

  const cust = await Customer.create({
    name: 'St4 Customer',
    phone: '9844444441',
    city: 'Jaipur',
    referralCode: 'ST4C01',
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

describe('Stage 4 Compliance & Operations', () => {
  it('returns 200 on /ready when DB is connected', async () => {
    const res = await request(app).get('/ready');
    expect(res.status).toBe(200);
    expect(res.body.ready).toBe(true);
  });

  it('blocks dispatch of near-expiry food (<45 days) and flags food/non-food bag split', async () => {
    const order = await Order.create({
      orderNumber: 'ORD-ST4-1',
      customerId: custId,
      customerName: 'St4 Customer',
      customerPhone: '9844444441',
      storeId,
      deliveryAddress: { house: '1', city: 'Jaipur', lat: 26.8, lng: 75.8 },
      items: [
        {
          productId: foodProdId,
          sku: 'ST4-FOOD-1',
          name: 'Near Expiry Milk',
          packSize: '1L',
          qty: 1,
          mrp: 60,
          unitPrice: 50,
          gstPercent: 0,
          status: 'picked',
        },
        {
          productId: nonFoodProdId,
          sku: 'ST4-CLEAN-1',
          name: 'Dish Soap',
          packSize: '500ml',
          qty: 1,
          mrp: 100,
          unitPrice: 90,
          gstPercent: 18,
          status: 'picked',
        },
      ],
      bill: { itemTotal: 140, grandTotal: 140 },
      paymentMode: 'cod',
      status: 'packing',
      handoverCode: '1111',
      deliveryOtp: '2222',
      etaAt: new Date(),
    });

    const blockedPack = await request(app)
      .post(`/v1/partner/orders/${order.id}/pack`)
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(blockedPack.status).toBe(400);
    expect(blockedPack.body.message).toMatch(/Shelf-life block/i);

    // Update batch expiry to 90 days -> pack succeeds & separateBagsRequired=true!
    await InventoryItem.updateOne(
      { storeId, productId: foodProdId },
      { $set: { expiryDate: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000) } }
    );
    const okPack = await request(app)
      .post(`/v1/partner/orders/${order.id}/pack`)
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(okPack.status).toBe(200);
    expect(okPack.body.separateBagsRequired).toBe(true);
  });

  it('supports DPDP consent, data export, GST invoice with seller FSSAI/GSTIN & breach log', async () => {
    const consent = await request(app)
      .post('/v1/customer/privacy/consent')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ purpose: 'order_notifications', granted: true });
    expect(consent.status).toBe(201);

    const exp = await request(app)
      .get('/v1/customer/privacy/export')
      .set('Authorization', `Bearer ${custToken}`);
    expect(exp.status).toBe(200);
    expect(exp.body.consents.length).toBe(1);

    const ord = await Order.findOne({ orderNumber: 'ORD-ST4-1' }).lean();
    const inv = await request(app)
      .get(`/v1/customer/orders/${ord!._id}/invoice`)
      .set('Authorization', `Bearer ${custToken}`);
    expect(inv.status).toBe(200);
    expect(inv.body.invoice.sellerGstin).toBe('08ABCDE6666F1Z5');
    expect(inv.body.invoice.sellerFssai).toBe('12226000000001');

    const breach = await request(app)
      .post('/v1/settings/breach-log')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'Test Drill', severity: 'low', affectedCount: 0, notes: 'Quarterly drill' });
    expect(breach.status).toBe(201);

    const comp = await request(app)
      .get('/v1/settings/compliance')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(comp.status).toBe(200);
    expect(comp.body.breaches.length).toBe(1);
  });
});
