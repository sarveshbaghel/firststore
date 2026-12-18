import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { corsOrigins, env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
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

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: corsOrigins, credentials: true }));
  app.use(express.json({ limit: '5mb' }));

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

  // Customer App Routes
  app.use('/v1/customer', customerAppRoutes);

  app.use((_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Endpoint not found' });
  });

  app.use(errorHandler);

  return app;
}
