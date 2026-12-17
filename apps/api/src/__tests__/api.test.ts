import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { AdminUser } from '../models/AdminUser';
import { AuditLog } from '../models/AuditLog';

let mongoServer: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());

  const hash = await bcrypt.hash('FirstStore@2026', 10);
  await AdminUser.create([
    {
      email: 'admin@firststore.in',
      name: 'Super Admin',
      phone: '9876543210',
      role: 'super_admin',
      status: 'active',
      mustChangePassword: false,
      passwordHash: hash,
    },
    {
      email: 'support@firststore.in',
      name: 'Support Agent',
      phone: '9876543212',
      role: 'support',
      status: 'active',
      mustChangePassword: false,
      passwordHash: hash,
    },
  ]);
}, 300_000);

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

async function loginAs(email: string, password: string): Promise<string> {
  const step1 = await request(app).post('/v1/auth/login').send({ email, password });
  expect(step1.status).toBe(200);
  const step2 = await request(app).post('/v1/auth/verify-otp').send({
    challengeToken: step1.body.challengeToken,
    otp: step1.body.devOtp,
  });
  expect(step2.status).toBe(200);
  return step2.body.accessToken as string;
}

describe('FirstStore API Core & RBAC', () => {
  it('returns health check', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('denies support agent access to settings/audit-logs (403) and logs the attempt (T-AD-01)', async () => {
    const supportToken = await loginAs('support@firststore.in', 'FirstStore@2026');
    const res = await request(app)
      .get('/v1/audit-logs')
      .set('Authorization', `Bearer ${supportToken}`);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FORBIDDEN');

    const log = await AuditLog.findOne({ event: 'forbidden_access_attempt' }).lean();
    expect(log).toBeTruthy();
    expect(log?.actorRole).toBe('support');
  });

  it('validates PAN and phone on franchise creation and allows super_admin to create', async () => {
    const adminToken = await loginAs('admin@firststore.in', 'FirstStore@2026');

    const invalid = await request(app)
      .post('/v1/franchises')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ownerName: 'Test Owner',
        phone: '12345',
        email: 'owner@test.in',
        businessName: 'Test Store',
        businessType: 'proprietorship',
        city: 'Jaipur',
        region: 'Rajasthan',
        pan: 'BADPAN',
      });
    expect(invalid.status).toBe(422);
    expect(invalid.body.code).toBe('VALIDATION_ERROR');

    const valid = await request(app)
      .post('/v1/franchises')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ownerName: 'Test Owner',
        phone: '9876501234',
        email: 'owner@test.in',
        businessName: 'Test Store',
        businessType: 'proprietorship',
        city: 'Jaipur',
        region: 'Rajasthan',
        pan: 'ABCDE1234F',
      });
    expect(valid.status).toBe(201);
    expect(valid.body.franchise.status).toBe('lead');
  });
});
