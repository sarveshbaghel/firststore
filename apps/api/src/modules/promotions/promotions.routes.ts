import { Router } from 'express';
import { z } from 'zod';
import { couponCodeSchema } from '@firststore/shared';
import { Coupon, Banner } from '../../models/Promotion';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { Errors } from '../../utils/errors';
import { recordAudit } from '../../utils/audit';

const router = Router();

const couponSchema = z.object({
  code: couponCodeSchema,
  type: z.enum(['flat', 'percent', 'free_delivery']),
  value: z.number().min(0),
  minCartValue: z.number().min(0).default(0),
  maxDiscount: z.number().min(0).default(0),
  usageLimitPerUser: z.number().int().min(1).default(1),
  usageLimitTotal: z.number().int().min(1).default(1000),
  validFrom: z.string(),
  validTo: z.string(),
  cityScope: z.array(z.string()).default([]),
  firstOrderOnly: z.boolean().default(false),
});

const bannerSchema = z.object({
  title: z.string().trim().min(2),
  imageUrl: z.string().min(1),
  linkType: z.enum(['category', 'product', 'url']).default('category'),
  linkTarget: z.string().min(1),
  placement: z.enum(['home_top', 'category']).default('home_top'),
  city: z.string().default('All'),
  startDate: z.string(),
  endDate: z.string(),
  sortOrder: z.number().int().default(0),
});

router.get('/coupons', requireAuth, requireModule('promotions'), async (_req, res, next) => {
  try {
    const items = await Coupon.find().sort({ createdAt: -1 }).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/coupons',
  requireAuth,
  requireModule('promotions', true),
  validate({ body: couponSchema }),
  async (req, res, next) => {
    try {
      const from = new Date(req.body.validFrom);
      const to = new Date(req.body.validTo);
      if (to <= from) {
        return next(
          Errors.validation([{ field: 'validTo', message: 'End date must be after the start date' }])
        );
      }

      const existing = await Coupon.findOne({ code: req.body.code.toUpperCase() });
      if (existing) {
        return next(
          Errors.validation([{ field: 'code', message: 'Coupon code is already in use' }])
        );
      }

      const coupon = await Coupon.create({ ...req.body, validFrom: from, validTo: to });
      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'coupon_created',
        objectType: 'Coupon',
        objectId: coupon.id,
        after: { code: coupon.code, type: coupon.type, value: coupon.value },
        req,
      });

      res.status(201).json({ coupon });
    } catch (err) {
      next(err);
    }
  }
);

router.patch('/coupons/:id/toggle', requireAuth, requireModule('promotions', true), async (req, res, next) => {
  try {
    const coupon = await Coupon.findById(req.params.id);
    if (!coupon) return next(Errors.notFound('Coupon'));
    coupon.isActive = !coupon.isActive;
    await coupon.save();
    res.json({ coupon });
  } catch (err) {
    next(err);
  }
});

router.get('/banners', requireAuth, requireModule('promotions'), async (_req, res, next) => {
  try {
    const items = await Banner.find().sort({ sortOrder: 1, createdAt: -1 }).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/banners',
  requireAuth,
  requireModule('promotions', true),
  validate({ body: bannerSchema }),
  async (req, res, next) => {
    try {
      const start = new Date(req.body.startDate);
      const end = new Date(req.body.endDate);
      if (end <= start) {
        return next(
          Errors.validation([{ field: 'endDate', message: 'End date must be after the start date' }])
        );
      }
      const banner = await Banner.create({ ...req.body, startDate: start, endDate: end });
      res.status(201).json({ banner });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
