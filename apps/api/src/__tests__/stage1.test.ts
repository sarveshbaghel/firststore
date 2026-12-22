import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { canOrderTransition } from '@firststore/shared';
import { createApp } from '../app';
import { connectDB, disconnectDB } from '../config/db';
import { AdminUser } from '../models/AdminUser';
import { AuditLog } from '../models/AuditLog';
import { Rider } from '../models/Rider';
import { decryptSensitive, encryptSensitive } from '../utils/crypto';

let mongoServer: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await connectDB(mongoServer.getUri());

  const hash = await bcrypt.hash('FirstStore@2026', 10);
  await AdminUser.create({
    email: 'stage1admin@firststore.in',
    name: 'Stage1 Admin',
    phone: '9876543299',
    role: 'super_admin',
    status: 'active',
    mustChangePassword: false,
    passwordHash: hash,
  });
}, 300_000);

afterAll(async () => {
  await disconnectDB();
  if (mongoServer) await mongoServer.stop();
});

describe('Stage 1 Foundation & Security (Sections A & G)', () => {
  it('validates unified canOrderTransition state machine', () => {
    expect(canOrderTransition('placed', 'accepted_by_store')).toBe(true);
    expect(canOrderTransition('placed', 'delivered')).toBe(false);
    expect(canOrderTransition('packed', 'rider_assigned')).toBe(true);
  });

  it('encrypts and decrypts sensitive identity fields and logs admin access', async () => {
    const rawUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
    const encrypted = encryptSensitive(rawUrl);
    expect(encrypted.startsWith('enc:v1:')).toBe(true);
    expect(decryptSensitive(encrypted)).toBe(rawUrl);

    const rider = await Rider.create({
      riderCode: 'RDR-ENC-1',
      name: 'Encrypted Rider',
      phone: '9722222221',
      city: 'Jaipur',
      status: 'approved',
      documents: [{ type: 'id_proof', url: encrypted, status: 'approved' }],
    });

    const step1 = await request(app)
      .post('/v1/auth/login')
      .send({ email: 'stage1admin@firststore.in', password: 'FirstStore@2026' });
    const step2 = await request(app)
      .post('/v1/auth/verify-otp')
      .send({ challengeToken: step1.body.challengeToken, otp: step1.body.devOtp });
    const adminToken = step2.body.accessToken as string;

    const docRes = await request(app)
      .get(`/v1/riders/${rider.id}/documents/id_proof`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(docRes.status).toBe(200);
    expect(docRes.body.url).toBe(rawUrl);

    const audit = await AuditLog.findOne({ event: 'identity_doc_accessed', objectId: rider.id }).lean();
    expect(audit).toBeTruthy();
  });

  it('rotates refresh tokens and revokes the token family on reuse', async () => {
    const login = await request(app)
      .post('/v1/rider/auth/login')
      .send({ phone: '9722222221', otp: '123456' });
    expect(login.status).toBe(200);
    const refresh1 = login.body.refreshToken as string;
    expect(refresh1).toBeTruthy();

    // Rotate once -> succeeds
    const rot1 = await request(app).post('/v1/rider/auth/refresh').send({ refreshToken: refresh1 });
    expect(rot1.status).toBe(200);
    const refresh2 = rot1.body.refreshToken as string;
    expect(refresh2).toBeTruthy();
    expect(refresh2).not.toBe(refresh1);

    // Reusing refresh1 triggers reuse detection and revokes refresh2 as well!
    const reuse = await request(app).post('/v1/rider/auth/refresh').send({ refreshToken: refresh1 });
    expect(reuse.status).toBe(401);

    const afterRevoke = await request(app)
      .post('/v1/rider/auth/refresh')
      .send({ refreshToken: refresh2 });
    expect(afterRevoke.status).toBe(401);
  });
});
