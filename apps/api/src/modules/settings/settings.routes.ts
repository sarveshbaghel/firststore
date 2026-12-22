import { Router } from 'express';
import { z } from 'zod';
import { CitySetting, AppConfig } from '../../models/PlatformSettings';
import { BreachLog, ConsentRecord } from '../../models/Compliance';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { recordAudit } from '../../utils/audit';

const router = Router();

router.get('/cities', requireAuth, requireModule('settings'), async (_req, res, next) => {
  try {
    const items = await CitySetting.find().sort({ city: 1 }).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/cities',
  requireAuth,
  requireModule('settings', true),
  validate({
    body: z.object({
      city: z.string().trim().min(2),
      region: z.string().trim().min(2),
      minOrderValue: z.number().min(0).default(99),
      deliveryFee: z.number().min(0).default(25),
      freeDeliveryThreshold: z.number().min(0).default(199),
      surgeFee: z.number().min(0).default(0),
      defaultGstPercent: z.number().min(0).default(5),
      isServiceable: z.boolean().default(true),
    }),
  }),
  async (req, res, next) => {
    try {
      const citySetting = await CitySetting.findOneAndUpdate(
        { city: req.body.city },
        req.body,
        { upsert: true, new: true }
      );

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'city_setting_updated',
        objectType: 'CitySetting',
        objectId: citySetting.id,
        after: req.body,
        req,
      });

      res.json({ citySetting });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/app-config', async (_req, res, next) => {
  try {
    const config = await AppConfig.findOne({ key: 'global' }).lean();
    if (!config) {
      const created = await AppConfig.create({ key: 'global' });
      res.json({ config: created });
      return;
    }
    res.json({ config });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/app-config',
  requireAuth,
  requireModule('settings', true),
  async (req, res, next) => {
    try {
      const config = await AppConfig.findOneAndUpdate({ key: 'global' }, req.body, {
        upsert: true,
        new: true,
      });

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'app_config_updated',
        objectType: 'AppConfig',
        after: req.body,
        req,
      });

      res.json({ config });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/compliance', requireAuth, requireModule('settings'), async (_req, res, next) => {
  try {
    const [config, breaches, consentCount] = await Promise.all([
      AppConfig.findOne({ key: 'global' }).lean(),
      BreachLog.find().sort({ createdAt: -1 }).limit(50).lean(),
      ConsentRecord.countDocuments(),
    ]);
    res.json({
      legalEntityName: config?.legalEntityName,
      grievanceOfficer: config?.grievanceOfficer,
      consentCount,
      breaches,
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/breach-log',
  requireAuth,
  requireModule('settings', true),
  validate({
    body: z.object({
      title: z.string().min(3),
      severity: z.enum(['low', 'medium', 'high', 'critical']),
      affectedCount: z.number().int().min(0).default(0),
      notes: z.string().min(3),
    }),
  }),
  async (req, res, next) => {
    try {
      const breach = await BreachLog.create({
        ...req.body,
        loggedBy: req.user!.name,
      });
      res.status(201).json({ breach });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
