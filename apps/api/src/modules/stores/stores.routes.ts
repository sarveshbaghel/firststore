import { Router } from 'express';
import { z } from 'zod';
import { deliveryRadiusSchema, STORE_STATUSES } from '@firststore/shared';
import { Store } from '../../models/Store';
import { Franchise } from '../../models/Franchise';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { Errors } from '../../utils/errors';
import { recordAudit } from '../../utils/audit';

const router = Router();

const createStoreSchema = z.object({
  franchiseId: z.string().min(1),
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().min(5),
  city: z.string().trim().min(2),
  region: z.string().trim().min(2),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  deliveryRadiusKm: deliveryRadiusSchema.default(3),
  maxOrdersAtOnce: z.number().int().min(1).default(15),
  packingTimeTargetMins: z.number().int().min(1).default(3),
  minOrderValue: z.number().min(0).default(99),
  deliveryFee: z.number().min(0).default(25),
  freeDeliveryThreshold: z.number().min(0).default(199),
});

/**
 * GET /v1/stores/serviceable?lat=...&lng=...
 * Public customer endpoint: finds nearest open store within delivery radius (PRD 12.4 & 15.5).
 */
router.get('/serviceable', async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (Number.isNaN(lat) || Number.isNaN(lng)) {
      return next(Errors.badRequest('Valid lat and lng query parameters are required'));
    }

    const candidates = await Store.find({
      status: { $in: ['open', 'busy'] },
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: 6000, // max 6 km radius per PRD 16.8
        },
      },
    })
      .sort({ activeOrderCount: 1 })
      .limit(5)
      .lean();

    if (candidates.length === 0) {
      res.json({ serviceable: false, store: null });
      return;
    }

    const best = candidates[0];
    const etaMins =
      (best.packingTimeTargetMins || 3) +
      9 +
      (best.status === 'busy' ? best.busyExtraMins || 10 : 0);

    res.json({
      serviceable: true,
      store: {
        id: best._id,
        name: best.name,
        code: best.code,
        status: best.status,
        etaMins,
        minOrderValue: best.minOrderValue,
        deliveryFee: best.deliveryFee,
        freeDeliveryThreshold: best.freeDeliveryThreshold,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/city-pause',
  requireAuth,
  requireModule('franchises', true),
  validate({
    body: z.object({
      city: z.string().trim().min(2),
      paused: z.boolean(),
    }),
  }),
  async (req, res, next) => {
    try {
      const nextStatus = req.body.paused ? 'closed' : 'open';
      const result = await Store.updateMany(
        { city: req.body.city, status: { $in: ['open', 'busy', 'closed'] } },
        { $set: { status: nextStatus } }
      );
      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: req.body.paused ? 'city_paused' : 'city_resumed',
        objectType: 'Store',
        after: { city: req.body.city, status: nextStatus, modifiedCount: result.modifiedCount },
        req,
      });
      res.json({ city: req.body.city, status: nextStatus, modifiedCount: result.modifiedCount });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/', requireAuth, requireModule('franchises'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.city === 'string' && req.query.city) filter.city = req.query.city;
    if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
    if (req.user?.role === 'franchise_manager' && req.user.assignedRegions.length > 0) {
      filter.region = { $in: req.user.assignedRegions };
    }

    const items = await Store.find(filter)
      .populate('franchiseId', 'ownerName businessName franchiseCode')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAuth,
  requireModule('franchises', true),
  validate({ body: createStoreSchema }),
  async (req, res, next) => {
    try {
      const franchise = await Franchise.findById(req.body.franchiseId);
      if (!franchise) return next(Errors.notFound('Franchise'));

      const code = `STR-${req.body.city.slice(0, 3).toUpperCase()}-${Date.now().toString().slice(-4)}`;
      const store = await Store.create({
        franchiseId: franchise._id,
        name: req.body.name,
        code,
        address: req.body.address,
        city: req.body.city,
        region: req.body.region,
        location: { type: 'Point', coordinates: [req.body.lng, req.body.lat] },
        deliveryRadiusKm: req.body.deliveryRadiusKm,
        maxOrdersAtOnce: req.body.maxOrdersAtOnce,
        packingTimeTargetMins: req.body.packingTimeTargetMins,
        minOrderValue: req.body.minOrderValue,
        deliveryFee: req.body.deliveryFee,
        freeDeliveryThreshold: req.body.freeDeliveryThreshold,
        status: 'draft',
      });

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'store_created',
        objectType: 'Store',
        objectId: store.id,
        after: { code, name: store.name, city: store.city },
        req,
      });

      res.status(201).json({ store });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/status',
  requireAuth,
  requireModule('franchises', true),
  validate({
    body: z.object({
      status: z.enum(STORE_STATUSES),
      busyExtraMins: z.number().int().min(5).max(60).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const store = await Store.findById(req.params.id);
      if (!store) return next(Errors.notFound('Store'));

      const prev = store.status;
      store.status = req.body.status;
      if (req.body.status === 'busy') {
        store.busyExtraMins = req.body.busyExtraMins ?? 15;
        store.busyUntil = new Date(Date.now() + 30 * 60 * 1000);
      } else {
        store.busyExtraMins = 0;
        store.busyUntil = undefined;
      }
      store.lastHeartbeatAt = new Date();
      await store.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'store_status_changed',
        objectType: 'Store',
        objectId: store.id,
        before: { status: prev },
        after: { status: store.status },
        req,
      });

      res.json({ store });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
