import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config();

export const envSchema = z.object({
  APP_ORIGIN: z.string().url().default("http://localhost:3000").transform(s => new URL(s).origin),
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/firststore'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-firststore-access-secret-key-32ch'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-firststore-refresh-secret-key-32ch'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  ALLOW_DEV_OTP: z.string().optional(),
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  FIREBASE_PROJECT_ID: z.string().default('firststore-f2a00'),
  CORS_ORIGINS: z
    .string()
    .default(
      'http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003,http://127.0.0.1:3000,http://127.0.0.1:3001,http://127.0.0.1:3002,http://127.0.0.1:3003'
    ),
}).refine(e => e.NODE_ENV !== 'production' || (
  [e.JWT_ACCESS_SECRET, e.JWT_REFRESH_SECRET].every(key => key.trim().length >= 32 && !/^(dev-firststore-|change-me-)/.test(key.trim())) &&
  e.JWT_ACCESS_SECRET !== e.JWT_REFRESH_SECRET && e.ALLOW_DEV_OTP !== 'true' &&
  /^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(e.APP_ORIGIN)
), 'Production requires distinct 32+ character JWT secrets, disabled development OTP and HTTPS outside loopback');

export const env = envSchema.parse(process.env);
export const allowDevOtp = env.NODE_ENV !== 'production' || env.ALLOW_DEV_OTP === 'true';
export const corsOrigins = env.NODE_ENV === "production" ? [env.APP_ORIGIN] : [env.APP_ORIGIN, ...env.CORS_ORIGINS.split(',').map((origin) =>
  origin.trim().replace(/\/+$/, '')
)];
