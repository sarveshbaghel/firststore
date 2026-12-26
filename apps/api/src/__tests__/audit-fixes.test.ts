import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { AdminUser } from '../models/AdminUser';
import { Customer } from '../models/Customer';

let mongoServer: MongoMemoryServer;
const app = createApp();
let adminToken = '';

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());

  const hash = await bcrypt.hash('FirstStore@2026', 10);
  await AdminUser.create({
    email: 'auditadmin@firststore.in',
    name: 'Audit Admin',
    phone: '9876543299',
    role: 'super_admin',
    status: 'active',
    mustChangePassword: false,
    passwordHash: hash,
  });

  const l1 = await request(app)
    .post('/v1/auth/login')
    .send({ email: 'auditadmin@firststore.in', password: 'FirstStore@2026' });
  const v1 = await request(app)
    .post('/v1/auth/verify-otp')
    .send({ challengeToken: l1.body.challengeToken, otp: l1.body.devOtp });
  adminToken = v1.body.accessToken;

  await Customer.create({ phone: '9876500001', name: 'Acq Test Customer' });
});

afterAll(async () => {
  await disconnectDB();
  await mongoServer.stop();
});

describe('Security, Password Reset, Feedback & Acquisition Audit Fixes', () => {
  it('supports single-use admin forgot-password and reset-password', async () => {
    const forgot = await request(app)
      .post('/v1/auth/forgot-password')
      .send({ email: 'auditadmin@firststore.in' });
    expect(forgot.status).toBe(200);
    expect(forgot.body.devResetToken).toBeTruthy();

    const reset = await request(app)
      .post('/v1/auth/reset-password')
      .send({ token: forgot.body.devResetToken, newPassword: 'NewStrong@Password1' });
    expect(reset.status).toBe(200);

    // Reusing the same token must fail (single-use)
    const reuse = await request(app)
      .post('/v1/auth/reset-password')
      .send({ token: forgot.body.devResetToken, newPassword: 'Another@Password2' });
    expect(reuse.status).toBe(400);

    // Login with new password succeeds
    const loginNew = await request(app)
      .post('/v1/auth/login')
      .send({ email: 'auditadmin@firststore.in', password: 'NewStrong@Password1' });
    expect(loginNew.status).toBe(200);
  });

  it('saves customer feedback, blocks honeypot spam, and exposes feedback & acquisition reports to admin only', async () => {
    const spam = await request(app).post('/v1/customer/feedback').send({
      rating: 5,
      category: 'app',
      message: 'Buy cheap followers now',
      website: 'https://spam.example',
    });
    expect(spam.status).toBe(400);

    const ok = await request(app).post('/v1/customer/feedback').send({
      rating: 5,
      category: 'delivery',
      message: 'Super fast 10 minute delivery!',
      website: '',
    });
    expect(ok.status).toBe(201);

    const unauth = await request(app).get('/v1/reports/summary?type=feedback');
    expect(unauth.status).toBe(401);

    const fbReport = await request(app)
      .get('/v1/reports/summary?type=feedback')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(fbReport.status).toBe(200);
    expect(fbReport.body.rows.length).toBeGreaterThanOrEqual(1);
    expect(fbReport.body.rows[0].message).toContain('Super fast');

    const acqReport = await request(app)
      .get('/v1/reports/summary?type=acquisition')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(acqReport.status).toBe(200);
    expect(acqReport.body.rows.some((r: { role: string }) => r.role === 'customer')).toBe(true);
  });
});
