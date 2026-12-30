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
import { Customer } from '../models/Customer';
import { DeviceToken } from '../models/DeviceToken';
import { RefreshToken } from '../models/RefreshToken';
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
      emailVerified: true,
      signInProvider: 'google.com',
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
      emailVerified: true,
      signInProvider: 'password',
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
      emailVerified: true,
      signInProvider: 'google.com',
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
      emailVerified: true,
      signInProvider: 'password',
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
      emailVerified: true,
      signInProvider: 'google.com',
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

  it('rejects unverified email on all /auth/firebase and /auth/signup routes', async () => {
    const spy = vi.spyOn(firebaseAuthUtil, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb_unverified_1',
      email: 'unverified@firststore.in',
      emailVerified: false,
      signInProvider: 'password',
    });

    const cust = await request(app)
      .post('/v1/customer/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(cust.status).toBe(403);

    const partnerLogin = await request(app)
      .post('/v1/partner/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(partnerLogin.status).toBe(403);

    const partnerSignup = await request(app).post('/v1/partner/auth/signup').send({
      idToken: 'mock-firebase-id-token-123456',
      name: 'Unverified Partner',
      phone: '9666666699',
      businessName: 'Test Store',
      city: 'Jaipur',
      address: '123 Road, Jaipur',
      consentGiven: true,
    });
    expect(partnerSignup.status).toBe(403);

    const riderLogin = await request(app)
      .post('/v1/rider/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(riderLogin.status).toBe(403);

    const riderSignup = await request(app).post('/v1/rider/auth/signup').send({
      idToken: 'mock-firebase-id-token-123456',
      name: 'Unverified Rider',
      phone: '9766666699',
      city: 'Jaipur',
      vehicleType: 'bike',
      consentGiven: true,
    });
    expect(riderSignup.status).toBe(403);

    spy.mockRestore();
  });

  it('requires verified Google sign-in and 2FA OTP step for admin /auth/firebase', async () => {
    const spy = vi.spyOn(firebaseAuthUtil, 'verifyFirebaseIdToken');

    // Non-Google provider rejected
    spy.mockResolvedValueOnce({
      uid: 'fb_admin_pwd',
      email: 'fbadmin@firststore.in',
      emailVerified: true,
      signInProvider: 'password',
    });
    const nonGoogle = await request(app)
      .post('/v1/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(nonGoogle.status).toBe(403);

    // Verified Google sign-in returns OTP challenge (no immediate accessToken)
    spy.mockResolvedValueOnce({
      uid: 'fb_admin_google',
      email: 'fbadmin@firststore.in',
      emailVerified: true,
      signInProvider: 'google.com',
    });
    const step1 = await request(app)
      .post('/v1/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(step1.status).toBe(200);
    expect(step1.body.requiresTwoStep).toBe(true);
    expect(step1.body.challengeToken).toBeTruthy();
    expect(step1.body.accessToken).toBeUndefined();

    // Complete 2FA OTP step
    const step2 = await request(app)
      .post('/v1/auth/verify-otp')
      .send({ challengeToken: step1.body.challengeToken, otp: step1.body.devOtp });
    expect(step2.status).toBe(200);
    expect(step2.body.accessToken).toBeTruthy();
    expect(step2.body.user.email).toBe('fbadmin@firststore.in');

    spy.mockRestore();
  });

  it('validates rider KYC documents (rejects placeholders and missing docs) and supports PATCH /v1/rider/profile without resetting approved status', async () => {
    const spy = vi.spyOn(firebaseAuthUtil, 'verifyFirebaseIdToken').mockResolvedValue({
      uid: 'fb_kyc_rider_1',
      email: 'kyc.rider@firststore.in',
      emailVerified: true,
      signInProvider: 'password',
    });

    const signup = await request(app).post('/v1/rider/auth/signup').send({
      idToken: 'mock-firebase-id-token-123456',
      name: 'KYC Rider',
      phone: '9766666688',
      city: 'Indore',
      vehicleType: 'bicycle',
      consentGiven: true,
    });
    expect(signup.status).toBe(201);
    const token = signup.body.accessToken as string;

    // Placeholder base64 image rejected
    const placeholderRes = await request(app)
      .post('/v1/rider/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'KYC Rider',
        city: 'Indore',
        vehicleType: 'bicycle',
        documents: [
          { type: 'id_proof', url: 'data:image/png;base64,iVBORw0KGgo=' },
          { type: 'selfie', url: 'data:image/png;base64,iVBORw0KGgo=' },
        ],
      });
    expect(placeholderRes.status).toBe(400);

    // Valid real-sized base64 payload for bicycle (id_proof + selfie) succeeds
    const validImg = `data:image/jpeg;base64,${'A'.repeat(600)}`;
    const missingForBike = await request(app)
      .post('/v1/rider/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'KYC Rider',
        city: 'Indore',
        vehicleType: 'bike',
        documents: [
          { type: 'id_proof', url: validImg },
          { type: 'selfie', url: validImg },
        ],
      });
    expect(missingForBike.status).toBe(400);

    const okOnboarding = await request(app)
      .post('/v1/rider/onboarding')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'KYC Rider',
        city: 'Indore',
        vehicleType: 'bicycle',
        documents: [
          { type: 'id_proof', url: validImg },
          { type: 'selfie', url: validImg },
        ],
      });
    expect(okOnboarding.status).toBe(200);
    expect(okOnboarding.body.rider.status).toBe('under_review');

    // Approve rider, then PATCH /profile must NOT reset status to under_review
    await Rider.updateOne({ phone: '9766666688' }, { $set: { status: 'approved' } });
    const patchProfile = await request(app)
      .patch('/v1/rider/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ city: 'Bhopal', upiId: 'kyc@upi', bankAccount: '123456789012', bankIfsc: 'HDFC0001234' });
    expect(patchProfile.status).toBe(200);
    expect(patchProfile.body.rider.city).toBe('Bhopal');
    expect(patchProfile.body.rider.payout.bankAccount).toMatch(/\*{4,}9012$/);

    const me = await request(app)
      .get('/v1/rider/me')
      .set('Authorization', `Bearer ${token}`);
    expect(me.status).toBe(200);
    expect(me.body.rider.status).toBe('approved');
    expect(me.body.rider.email).toBe('kyc.rider@firststore.in');
    expect(me.body.rider.documents[0].url).toBeUndefined();
    expect(me.body.rider.documents[0].hasFile).toBe(true);

    spy.mockRestore();
  });

  it('registers/removes device tokens and deletes customer/rider/partner accounts cleanly', async () => {
    const spy = vi.spyOn(firebaseAuthUtil, 'verifyFirebaseIdToken');

    // Customer Firebase login + device token + delete-account
    spy.mockResolvedValueOnce({
      uid: 'fb_del_cust',
      email: 'delcust@firststore.in',
      phone: '9877777701',
      emailVerified: true,
      signInProvider: 'password',
      name: 'Delete Customer',
    });
    const custRes = await request(app)
      .post('/v1/customer/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(custRes.status).toBe(200);
    const custToken = custRes.body.accessToken as string;
    const custId = custRes.body.customer.id as string;

    const regToken = await request(app)
      .post('/v1/customer/device-token')
      .set('Authorization', `Bearer ${custToken}`)
      .send({ token: 'fcm-test-token-customer-12345', platform: 'android' });
    expect(regToken.status).toBe(200);
    expect(await DeviceToken.countDocuments({ subjectId: custId, subjectType: 'customer' })).toBe(1);

    const delCust = await request(app)
      .post('/v1/customer/delete-account')
      .set('Authorization', `Bearer ${custToken}`);
    expect(delCust.status).toBe(200);
    expect(delCust.body.deleted).toBe(true);

    const anonCust = await Customer.findById(custId).lean();
    expect(anonCust?.isAnonymised).toBe(true);
    expect(anonCust?.phone).toBeUndefined();
    expect(anonCust?.firebaseUid).toBeUndefined();
    expect(await RefreshToken.countDocuments({ subjectId: custId, subjectType: 'customer' })).toBe(0);
    expect(await DeviceToken.countDocuments({ subjectId: custId, subjectType: 'customer' })).toBe(0);

    // Rider with cashHeld > 0 is blocked from deleting account
    spy.mockResolvedValueOnce({
      uid: 'fb_kyc_rider_1',
      email: 'kyc.rider@firststore.in',
      emailVerified: true,
      signInProvider: 'google.com',
    });
    const riderLogin = await request(app)
      .post('/v1/rider/auth/firebase')
      .send({ idToken: 'mock-firebase-id-token-123456' });
    expect(riderLogin.status).toBe(200);
    const riderToken = riderLogin.body.accessToken as string;
    const riderId = riderLogin.body.rider.id as string;

    await Rider.updateOne({ _id: riderId }, { $set: { cashHeld: 150 } });
    const blockedRiderDel = await request(app)
      .post('/v1/rider/delete-account')
      .set('Authorization', `Bearer ${riderToken}`);
    expect(blockedRiderDel.status).toBe(400);

    await Rider.updateOne({ _id: riderId }, { $set: { cashHeld: 0, isOnline: false } });
    const okRiderDel = await request(app)
      .post('/v1/rider/delete-account')
      .set('Authorization', `Bearer ${riderToken}`);
    expect(okRiderDel.status).toBe(200);
    const anonRider = await Rider.findById(riderId).lean();
    expect(anonRider?.phone).toBeUndefined();
    expect(anonRider?.firebaseUid).toBeUndefined();

    spy.mockRestore();
  });
});
