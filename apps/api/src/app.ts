import { csrf } from './middleware/csrf';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { corsOrigins, env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { stripMongoOperators } from './utils/sanitize';
import authRoutes from './modules/auth/auth.routes';
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import franchiseRoutes from './modules/franchises/franchises.routes';
import storeRoutes from './modules/stores/stores.routes';
import catalogueRoutes from './modules/catalogue/catalogue.routes';
import pricingRoutes from './modules/pricing/pricing.routes';
import orderRoutes from './modules/orders/orders.routes';
import refundRoutes from './modules/refunds/refunds.routes';
import riderRoutes from './modules/riders/riders.routes';
import customerAdminRoutes from './modules/customers/customers.routes';
import promotionRoutes from './modules/promotions/promotions.routes';
import settlementRoutes from './modules/settlements/settlements.routes';
import reportRoutes from './modules/reports/reports.routes';
import settingsRoutes from './modules/settings/settings.routes';
import auditLogRoutes from './modules/audit-logs/auditLogs.routes';
import userRoutes from './modules/users/users.routes';
import customerAppRoutes from './modules/customer-api/customer.routes';
import partnerAppRoutes from './modules/partner-api/partner.routes';
import riderAppRoutes from './modules/rider-api/rider.routes';
import razorpayWebhookRoutes from './modules/webhooks/razorpay.routes';
import { storageProvider } from './services/storageProvider';

export function createApp() {
  const app = express();

  if (env.NODE_ENV === 'production') app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const clean = origin.replace(/\/+$/, '');
        if (corsOrigins.includes(clean)) return callback(null, true);
        if (
          env.NODE_ENV !== 'production' &&
          /^https?:\/\/(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)(:\d+)?$/.test(
            clean
          )
        ) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  // Raw-body webhook BEFORE express.json() so HMAC signature verification sees exact bytes
  app.use('/v1/webhooks', express.raw({ type: 'application/json', limit: '2mb' }), razorpayWebhookRoutes);

  app.use(express.json({ limit: '5mb' }));
  app.use((req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
      req.body = stripMongoOperators(req.body);
    }
    if (req.query && typeof req.query === 'object') {
      req.query = stripMongoOperators(req.query) as typeof req.query;
    }
    next();
  });

  app.use('/v1', csrf);
  app.get('/v1/csrf', (_req, res) => { res.set('Cache-Control','no-store').sendStatus(204); });
  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev'));
    app.use(
      '/v1',
      rateLimit({
        windowMs: 60 * 1000,
        max: 400,
        standardHeaders: true,
        legacyHeaders: false,
      })
    );
  }

  app.get('/', (_req, res) => {
    res.json({ status: 'ok', service: 'firststore-api', health: '/health' });
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'firststore-api', timestamp: new Date().toISOString() });
  });

  app.get('/ready', (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    res.status(dbReady ? 200 : 503).json({
      ready: dbReady,
      mongoState: mongoose.connection.readyState,
      timestamp: new Date().toISOString(),
    });
  });

  // Admin & Core Routes
  app.use('/v1/auth', authRoutes);
  app.use('/v1/dashboard', dashboardRoutes);
  app.use('/v1/franchises', franchiseRoutes);
  app.use('/v1/stores', storeRoutes);
  app.use('/v1/catalogue', catalogueRoutes);
  app.use('/v1/pricing', pricingRoutes);
  app.use('/v1/orders', orderRoutes);
  app.use('/v1/refunds', refundRoutes);
  app.use('/v1/riders', riderRoutes);
  app.use('/v1/customers', customerAdminRoutes);
  app.use('/v1/promotions', promotionRoutes);
  app.use('/v1/settlements', settlementRoutes);
  app.use('/v1/reports', reportRoutes);
  app.use('/v1/settings', settingsRoutes);
  app.use('/v1/audit-logs', auditLogRoutes);
  app.use('/v1/users', userRoutes);

  // Customer, Partner & Rider App Routes
  app.use('/v1/customer', customerAppRoutes);
  app.use('/v1/partner', partnerAppRoutes);
  app.use('/v1/rider', riderAppRoutes);

  // Signed private object retrieval
  app.get('/v1/files/:key', async (req, res) => {
    const key = String(req.params.key || '');
    const expires = String(req.query.expires || '');
    const sig = String(req.query.sig || '');
    if (!storageProvider.verifySignedPath(key, expires, sig)) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'Invalid or expired file link' });
      return;
    }
    const obj = await storageProvider.readObject(key);
    if (!obj) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'File not found' });
      return;
    }
    res.setHeader('Content-Type', obj.mimeType);
    res.send(obj.buffer);
  });

  app.use((_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Endpoint not found' });
  });

  app.use(errorHandler);

  return app;
}
