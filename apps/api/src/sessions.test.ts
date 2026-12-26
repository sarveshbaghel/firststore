import { expect, it } from 'vitest';
import request from 'supertest';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env, envSchema } from './config/env';
import { requireAuth, requireCustomerAuth } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { csrf } from './middleware/csrf';
import { csrfName } from './utils/cookies';

const app = express();
app.use('/v1', csrf);
app.post('/v1/customer/test', requireCustomerAuth, (_,res) => { res.sendStatus(204); });
app.get('/admin', requireAuth, (_,res) => { res.sendStatus(204); });
app.use(errorHandler);
const token = jwt.sign({id:'123', type:'customer'}, env.JWT_ACCESS_SECRET);
const cookies = 'fs_customer_access=' + token + '; ' + csrfName + '=abc';
it('isolates roles and rejects challenges', async () => {
  await request(app).get('/admin').set('Cookie', cookies).expect(401);
  const challenge = jwt.sign({id:'123',purpose:'2fa'}, env.JWT_ACCESS_SECRET);
  await request(app).get('/admin').set('Cookie', 'fs_admin_access=' + challenge).expect(403);
});
it('requires same origin and double submit for cookies only', async () => {
  const post = () => request(app).post('/v1/customer/test').set('Cookie',cookies);
  await post().set('Origin',env.APP_ORIGIN).expect(403);
  await post().set('X-CSRF-Token','abc').expect(403);
  await post().set('Origin',env.APP_ORIGIN).set('X-CSRF-Token','abc').expect(204);
  await post().set('Authorization','Bearer ' + token).expect(204);
});
it('rejects production defaults', () => {
  const prod = {NODE_ENV:'production', JWT_ACCESS_SECRET:'a'.repeat(40), JWT_REFRESH_SECRET:'b'.repeat(40)};
  expect(envSchema.safeParse(prod).success).toBe(true);
  for (const invalid of [
    {JWT_ACCESS_SECRET: undefined}, {JWT_REFRESH_SECRET: 'change-me-refresh-secret-min-32-chars'},
    {JWT_REFRESH_SECRET: 'too-short'}, {ALLOW_DEV_OTP:'true'}, {APP_ORIGIN:'http://example.com'},
  ]) expect(envSchema.safeParse({...prod, ...invalid}).success).toBe(false);
});
