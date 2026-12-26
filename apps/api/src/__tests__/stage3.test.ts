import { createServer } from 'node:http';
import { io, Socket } from 'socket.io-client';
import { initSocket } from '../realtime/socket';
import { Customer } from '../models/Customer';
import { csrfName } from '../utils/cookies';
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
import { StaffUser } from '../models/StaffUser';
import { Rider } from '../models/Rider';
import { Refund } from '../models/Refund';
import { Order } from '../models/Order';

let mongoServer: MongoMemoryServer;
const app = createApp();

let admin1Token = '';
let admin2Token = '';
let partnerToken = '';
let pickerToken = '';
let riderToken = '';
let storeId = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());
  await Rider.createIndexes();

  const hash = await bcrypt.hash('FirstStore@2026', 10);
  await AdminUser.create([
    {
      email: 'st3a1@firststore.in',
      name: 'Admin One',
      phone: '9876543271',
      role: 'super_admin',
      status: 'active',
      mustChangePassword: false,
      passwordHash: hash,
    },
    {
      email: 'st3a2@firststore.in',
      name: 'Admin Two',
      phone: '9876543272',
      role: 'finance',
      status: 'active',
      mustChangePassword: false,
      passwordHash: hash,
    },
  ]);

  const l1 = await request(app).post('/v1/auth/login').send({ email: 'st3a1@firststore.in', password: 'FirstStore@2026' });
  const v1 = await request(app).post('/v1/auth/verify-otp').send({ challengeToken: l1.body.challengeToken, otp: l1.body.devOtp });
  admin1Token = v1.body.accessToken;

  const l2 = await request(app).post('/v1/auth/login').send({ email: 'st3a2@firststore.in', password: 'FirstStore@2026' });
  const v2 = await request(app).post('/v1/auth/verify-otp').send({ challengeToken: l2.body.challengeToken, otp: l2.body.devOtp });
  admin2Token = v2.body.accessToken;

  const franchise = await Franchise.create({
    franchiseCode: 'FRN-ST3-1',
    ownerName: 'St3 Owner',
    phone: '9633333331',
    email: 'st3@firststore.in',
    businessName: 'St3 LLP',
    businessType: 'proprietorship',
    city: 'Jaipur',
    region: 'Rajasthan',
    pan: 'ABCDE7777F',
    status: 'active',
  });

  const store = await Store.create({
    franchiseId: franchise._id,
    name: 'St3 Store',
    code: 'STR-ST3-1',
    address: 'Addr',
    city: 'Jaipur',
    region: 'Rajasthan',
    location: { type: 'Point', coordinates: [75.8, 26.8] },
    status: 'open',
  });
  storeId = store.id;

  const cat = await Category.create({ name: 'Dairy', nameHi: 'डेयरी', slug: 'dairy-st3', level: 1 });
  const prod = await Product.create({
    sku: 'ST3-SKU-1',
    barcode: '8900000000033',
    name: 'St3 Curd',
    nameHi: 'दही',
    brand: 'Amul',
    categoryId: cat._id,
    packSize: '400g',
    unit: 'g',
    mrp: 40,
    sellingPrice: 38,
    gstPercent: 5,
    status: 'active',
  });
  await InventoryItem.create({
    storeId: store._id,
    productId: prod._id,
    onHand: 3,
    reserved: 0,
    reorderLevel: 10,
    expiryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
    isAvailable: true,
  });

  const pinHash = await bcrypt.hash('1234', 10);
  const [owner, picker] = await StaffUser.create([
    {
      name: 'St3 Owner',
      phone: '9633333332',
      role: 'owner',
      franchiseId: franchise._id,
      storeIds: [store._id],
      pinHash,
      isActive: true,
    },
    {
      name: 'St3 Picker',
      phone: '9633333333',
      role: 'picker',
      franchiseId: franchise._id,
      storeIds: [store._id],
      pinHash,
      isActive: true,
    },
  ]);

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
  pickerToken = jwt.sign(
    {
      id: picker.id,
      phone: picker.phone,
      name: picker.name,
      role: picker.role,
      franchiseId: franchise.id,
      storeIds: [store.id],
      type: 'partner',
    },
    env.JWT_ACCESS_SECRET
  );

  const rider = await Rider.create({
    riderCode: 'RDR-ST3-1',
    name: 'St3 Rider',
    phone: '9733333331',
    city: 'Jaipur',
    status: 'approved',
    cashHeld: 0,
  });
  riderToken = jwt.sign(
    { id: rider.id, phone: rider.phone, name: rider.name, riderCode: rider.riderCode, type: 'rider' },
    env.JWT_ACCESS_SECRET
  );
}, 300_000);

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) await mongoServer.stop();
});

describe('Stage 3 Store, Rider & Admin Operations', () => {
  it('handles COD checkout, packing, live offer, GPS, delivery and deposit with concurrent role cookies', async () => {
    const customer = await Customer.create({
      name: 'Test Customer', phone: '9899999999', city: 'Jaipur', referralCode: 'COD-TEST',
    });
    const token = jwt.sign({id: customer.id, type:'customer'}, env.JWT_ACCESS_SECRET);
    const cookies = [
      'fs_customer_access=' + token, 'fs_partner_access=' + partnerToken,
      'fs_rider_access=' + riderToken, 'fs_admin_access=' + admin1Token, csrfName + '=test',
    ].join('; ');
    const headers = {Cookie: cookies, Origin: env.APP_ORIGIN, 'X-CSRF-Token': 'test'};
    const server = createServer(app);
    const sockets = initSocket(server);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as {port:number}).port;
    const connect = (role:string) => io('http://127.0.0.1:' + port, {
      auth: {role}, transports: ['websocket'], extraHeaders: headers, reconnection: false,
    });
    const rider = connect('rider');
    const tracker = connect('customer');
    const receive = (socket: Socket, event: string) => new Promise<any>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Missing ' + event)), 10000);
      socket.once(event, data => { clearTimeout(timer); resolve(data); });
    });
    const post = async (path:string, body = {}) => {
      const res = await request(server).post('/v1/' + path).set(headers).send(body);
      expect(res.status, path + ': ' + res.text).toBeLessThan(300);
      return res.body;
    };
    try {
      await Promise.all([receive(rider,'connect'), receive(tracker,'connect')]);
      await Rider.updateOne({riderCode:'RDR-ST3-1'}, {
        isOnline:true, availability:'online', assignedStoreId:storeId,
        location: {type:'Point',coordinates:[75.8,26.8]}, locationUpdatedAt:new Date(),
      });
      const category = await Category.findOne({slug:'dairy-st3'});
      const product = await Product.create({
        sku:'COD-TEST', barcode:'8900000000066', name:'Milk', nameHi:'दूध', brand:'Test',
        categoryId:category!._id, packSize:'1L', unit:'l', mrp:120, sellingPrice:110,
        gstPercent:5, status:'active',
      });
      await InventoryItem.create({storeId, productId:product._id, onHand:100, reserved:0, isAvailable:true});
      const coords = {lat:26.8, lng:75.8};
      const {order} = await post('customer/orders', {
        storeId, items:[{productId:product.id, qty:1}], paymentMode:'cod',
        deliveryAddress:{house:'1',city:'Jaipur',...coords},
      });
      tracker.emit('join:order', order._id);
      const partnerPath = 'partner/orders/' + order._id;
      const riderPath = 'rider/orders/' + order._id;
      await post(partnerPath + '/accept');
      await request(server).patch('/v1/' + partnerPath + '/items/0').set(headers)
        .send({status:'picked'}).expect(200);
      const offer = receive(rider,'order:offer');
      await post(partnerPath + '/pack');
      const liveOffer = await offer;
      expect(liveOffer.orderId).toBe(order._id);
      expect(Date.parse(liveOffer.expiresAt)).toBeGreaterThan(Date.now());
      await post(riderPath + '/accept');
      await post(riderPath + '/arrived-store');
      await post(riderPath + '/pickup',{handoverCode:order.handoverCode});
      const gps = receive(tracker,'rider:location');
      await post('rider/location', coords);
      expect(await gps).toMatchObject(coords);
      await post(riderPath + '/arrived-customer', coords);
      const amount = order.bill.grandTotal;
      await post(riderPath + '/deliver',{deliveryOtp:order.deliveryOtp, codAmount:amount});
      await post('rider/cod-deposit',{amount, depositedTo:'Test Store'});
      const deposits = await request(server).get('/v1/riders/cod-deposits').set(headers).expect(200);
      expect(deposits.body.items[0].amount).toBe(amount);
      await request(server).get('/v1/orders/' + order._id).set(headers).expect(200);
      expect((await Order.findById(order._id))?.status).toBe('delivered');
    } finally {
      rider.disconnect();
      tracker.disconnect();
      await sockets.close();
    }
  }, 60000);

  it('supports partner store settings, bulk inventory, expiry & reorder suggestions with picker guard', async () => {
    const pickerDeny = await request(app)
      .patch(`/v1/partner/stores/${storeId}/settings`)
      .set('Authorization', `Bearer ${pickerToken}`)
      .send({ maxOrdersAtOnce: 25 });
    expect(pickerDeny.status).toBe(403);

    const ownerSave = await request(app)
      .patch(`/v1/partner/stores/${storeId}/settings`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ maxOrdersAtOnce: 25, scheduledCloseTime: '22:30' });
    expect(ownerSave.status).toBe(200);
    expect(ownerSave.body.settings.maxOrdersAtOnce).toBe(25);

    const expRes = await request(app)
      .get(`/v1/partner/stores/${storeId}/inventory/expiring`)
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(expRes.status).toBe(200);
    expect(expRes.body.items.length).toBe(1);

    const bulkRes = await request(app)
      .post(`/v1/partner/stores/${storeId}/inventory/bulk`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ rows: [{ sku: 'ST3-SKU-1', onHand: 5 }] });
    expect(bulkRes.status).toBe(200);
    expect(bulkRes.body.updated).toBe(1);

    const reorderRes = await request(app)
      .get(`/v1/partner/stores/${storeId}/inventory/reorder-suggestions`)
      .set('Authorization', `Bearer ${partnerToken}`);
    expect(reorderRes.status).toBe(200);
    expect(reorderRes.body.items[0].suggestedQty).toBeGreaterThan(0);

    const disputeRes = await request(app)
      .post(`/v1/partner/stores/${storeId}/disputes`)
      .set('Authorization', `Bearer ${partnerToken}`)
      .send({ amount: 150, reason: 'Incorrect penalty', note: 'Rider was late, not store' });
    expect(disputeRes.status).toBe(201);
  });

  it('supports rider shift booking & demand heatmap', async () => {
    const book = await request(app)
      .post('/v1/rider/shifts')
      .set('Authorization', `Bearer ${riderToken}`)
      .send({ date: '2026-12-25', slot: '19:00-23:00' });
    expect(book.status).toBe(201);

    const heat = await request(app)
      .get('/v1/rider/demand-heatmap')
      .set('Authorization', `Bearer ${riderToken}`);
    expect(heat.status).toBe(200);
    expect(heat.body.zones.length).toBeGreaterThanOrEqual(1);
  });

  it('enforces maker-checker on large refunds, city pause & settlement reconciliation', async () => {
    const ord = await Order.create({
      orderNumber: 'ORD-ST3-1',
      customerName: 'C',
      customerPhone: '9833333331',
      storeId,
      deliveryAddress: { house: '1', city: 'Jaipur', lat: 26.8, lng: 75.8 },
      items: [],
      bill: { itemTotal: 3000, grandTotal: 3000 },
      paymentMode: 'upi',
      paymentStatus: 'paid',
      status: 'delivered',
      handoverCode: '1111',
      deliveryOtp: '2222',
      etaAt: new Date(),
    });

    const refund = await Refund.create({
      refundNumber: 'RFD-ST3-1',
      orderId: ord._id,
      orderNumber: ord.orderNumber,
      customerName: 'C',
      customerPhone: '9833333331',
      storeId,
      amount: 2500,
      type: 'partial',
      reason: 'damaged',
      destination: 'wallet',
      status: 'requested',
      requestedBy: 'Support',
    });

    // Admin One approves
    const appRes = await request(app)
      .patch(`/v1/refunds/${refund.id}/decision`)
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ action: 'approve' });
    expect(appRes.status).toBe(200);

    // Same Admin One cannot process > ₹2,000 refund (maker-checker!)
    const sameAdminProc = await request(app)
      .patch(`/v1/refunds/${refund.id}/decision`)
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ action: 'process' });
    expect(sameAdminProc.status).toBe(403);

    // Admin Two processes cleanly
    const diffAdminProc = await request(app)
      .patch(`/v1/refunds/${refund.id}/decision`)
      .set('Authorization', `Bearer ${admin2Token}`)
      .send({ action: 'process' });
    expect(diffAdminProc.status).toBe(200);

    const recon = await request(app)
      .get('/v1/settlements/reconciliation')
      .set('Authorization', `Bearer ${admin1Token}`);
    expect(recon.status).toBe(200);
    expect(recon.body.totalMismatches).toBe(0);

    const pause = await request(app)
      .post('/v1/stores/city-pause')
      .set('Authorization', `Bearer ${admin1Token}`)
      .send({ city: 'Jaipur', paused: true });
    expect(pause.status).toBe(200);
    expect(pause.body.status).toBe('closed');
  });
});
