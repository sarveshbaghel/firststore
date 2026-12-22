import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { AdminUser } from '../models/AdminUser';
import { Franchise } from '../models/Franchise';
import { Store } from '../models/Store';
import { StaffUser } from '../models/StaffUser';
import { Rider } from '../models/Rider';
import * as firebaseAuthUtil from '../utils/firebaseAuth';

let mongoServer: MongoMemoryServer;
const app = createApp();
let adminToken = '';
let franchiseId = '';
let storeId = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());

  const hash = await bcrypt.hash('FirstStore@2026', 10);
  await AdminUser.create({
    email: 'fbadmin@firststore.in',
    name: 'FB Admin',
    phone: '9876543211',
    role: 'super_admin',
    status: 'active',
    mustChangePassword: false,
    passwordHash: hash,
  });
  const l1 = await request(app)
    .post('/v1/auth/login')
    .send({ email: 'fbadmin@firststore.in', password: 'FirstStore@2026' });
  const v1 = await request(app)
    .post('/v1/auth/verify-otp')
    .send({ challengeToken: l1.body.challengeToken, otp: l1.body.devOtp });
  adminToken = v1.body.accessToken;

  const franchise = await Franchise.create({
    franchiseCode: 'FRN-FB-1',
    ownerName: 'FB Owner',
    phone: '9666666661',
    email: 'fb@firststore.in',
    businessName: 'FB Mart',
    businessType: 'proprietorship',
    city: 'Jaipur',
    region: 'Rajasthan',
    pan: 'ABCDE4444F',
    status: 'active',
  });
  franchiseId = franchise.id;

  const store = await Store.create({
    franchiseId: franchise._id,
    name: 'FB Store',
    code: 'STR-FB-1',
    address: 'Addr',
    city: 'Jaipur',
    region: 'Rajasthan',
    location: { type: 'Point', coordinates: [75.8, 26.8] },
    status: 'open',
  });
  storeId = store.id;
}, 300_000);

afterAll(async () => {
  vi.restoreAllMocks();
  await disconnectDB();
  if (mongoServer) await mongoServer.stop();
});

describe('Firebase Google & Email Auth for Partner & Rider', () => {
  it('handles partner signup -> pending block -> admin approval -> login + uid/email link', async () => {
    const spy = vi.spyOn(firebaseAuthUtil, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb_partner_new_1',
      email: 'newpartner@firststore.in',
      name: 'New Partner',
    });

    const signup = await request(app).post('/v1/partner/auth/signup').send({
      idToken: 'mock-firebase-id-token-123456',
      name: 'New Partner',
      phone: '9666666670',
      businessName: 'New Mart',
      city: 'Jaipur',
      address: '123 Main Road, Jaipur',
      consentGiven: true,
    });
    expect(signup.status).toBe(201);
    expect(signup.body.status).toBe('pending');

    // Pending partner cannot log in
    const pendingLogin = await request(app)
      .post('/v1/partner/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(pendingLogin.status).toBe(403);
    expect(pendingLogin.body.code).toBe('ACCOUNT_PENDING');

    // Admin approves application
    const appsList = await request(app)
      .get('/v1/franchises/partner-applications')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(appsList.status).toBe(200);
    const appId = appsList.body.items[0]._id;

    const approve = await request(app)
      .patch(`/v1/franchises/partner-applications/${appId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'approve' });
    expect(approve.status).toBe(200);

    // Approved partner logs in cleanly with Google/Email Firebase token
    const okLogin = await request(app)
      .post('/v1/partner/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.accessToken).toBeTruthy();
    spy.mockRestore();
  });

  it('activates invited staff via signup phone match preserving assigned role & stores without duplicates', async () => {
    await StaffUser.create({
      name: 'Invited Picker',
      phone: '9666666671',
      role: 'picker',
      status: 'invited',
      franchiseId,
      storeIds: [storeId],
      isActive: false,
    });

    const spy = vi.spyOn(firebaseAuthUtil, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb_invited_picker_1',
      email: 'invited.picker@firststore.in',
    });

    const res = await request(app).post('/v1/partner/auth/signup').send({
      idToken: 'mock-firebase-id-token-123456',
      name: 'Invited Picker',
      phone: '9666666671',
      businessName: 'FB Mart',
      city: 'Jaipur',
      address: 'Store Address',
      consentGiven: true,
    });
    expect(res.status).toBe(200);
    expect(res.body.activatedInvited).toBe(true);
    expect(res.body.staff.role).toBe('picker');
    expect(res.body.staff.stores.length).toBe(1);

    const count = await StaffUser.countDocuments({ phone: '9666666671' });
    expect(count).toBe(1);
    spy.mockRestore();
  });

  it('links existing rider by email, supports rider signup, blocks blocked rider, rejects expired token & isolates rider token from partner', async () => {
    await Rider.create({
      riderCode: 'RDR-FB-1',
      name: 'Existing Rider',
      phone: '9766666670',
      email: 'existing.rider@firststore.in',
      city: 'Jaipur',
      status: 'approved',
    });

    const spy = vi.spyOn(firebaseAuthUtil, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb_existing_rider_1',
      email: 'existing.rider@firststore.in',
    });

    const loginExisting = await request(app)
      .post('/v1/rider/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(loginExisting.status).toBe(200);
    const riderToken = loginExisting.body.accessToken as string;

    const linked = await Rider.findOne({ phone: '9766666670' }).lean();
    expect(linked?.firebaseUid).toBe('fb_existing_rider_1');

    // Rider token rejected by partner route
    const crossApp = await request(app)
      .get('/v1/partner/me')
      .set('Authorization', `Bearer ${riderToken}`);
    expect(crossApp.status).toBe(401);

    // New rider signup with email + phone in body
    spy.mockResolvedValueOnce({
      uid: 'fb_new_rider_2',
      email: 'new.rider@firststore.in',
    });
    const riderSignup = await request(app).post('/v1/rider/auth/signup').send({
      idToken: 'mock-firebase-id-token-123456',
      name: 'New Rider',
      phone: '9766666671',
      city: 'Jaipur',
      vehicleType: 'ev',
      consentGiven: true,
    });
    expect(riderSignup.status).toBe(201);
    expect(riderSignup.body.rider.status).toBe('pending_kyc');

    // Blocked rider rejected
    await Rider.create({
      riderCode: 'RDR-FB-BLK',
      name: 'Blocked Rider',
      phone: '9766666672',
      email: 'blocked.rider@firststore.in',
      city: 'Jaipur',
      status: 'blocked',
      blockReason: 'Fraud',
    });
    spy.mockResolvedValueOnce({
      uid: 'fb_blk_rider',
      email: 'blocked.rider@firststore.in',
    });
    const blkLogin = await request(app)
      .post('/v1/rider/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(blkLogin.status).toBe(403);

    // Expired/invalid Firebase token rejected
    spy.mockRejectedValueOnce(Object.assign(new Error('Expired'), { statusCode: 401 }));
    const expLogin = await request(app)
      .post('/v1/rider/auth/firebase')
      .send({ idToken: 'expired-firebase-id-token-123456' });
    expect(expLogin.status).toBeGreaterThanOrEqual(401);

    spy.mockRestore();
  });
});
