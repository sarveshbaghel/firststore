import { Router } from 'express';
import { z } from 'zod';
import { mandatoryReasonSchema } from '@firststore/shared';
import { PriceRule } from '../../models/PriceRule';
import { InventoryItem } from '../../models/InventoryItem';
import { Product } from '../../models/Catalogue';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { Errors } from '../../utils/errors';
import { recordAudit } from '../../utils/audit';

const router = Router();

const priceRuleSchema = z.object({
  productId: z.string().min(1),
  city: z.string().trim().min(2),
  storeId: z.string().optional(),
  citySellingPrice: z.number().positive(),
  overridePrice: z.number().positive().optional(),
  allowedBandPercent: z.number().min(0).max(50).default(10),
  effectiveFrom: z.string().optional(),
  effectiveTo: z.string().optional(),
});

router.get('/rules', requireAuth, requireModule('pricing_inventory'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.city === 'string' && req.query.city) filter.city = req.query.city;
    if (typeof req.query.storeId === 'string' && req.query.storeId) filter.storeId = req.query.storeId;

    const items = await PriceRule.find(filter)
      .populate('productId', 'sku name mrp sellingPrice')
      .populate('storeId', 'name code city')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/pricing/rules
 * Enforces store override band validation (PRD AD-05 & T-AD-04).
 */
router.post(
  '/rules',
  requireAuth,
  requireModule('pricing_inventory', true),
  validate({ body: priceRuleSchema }),
  async (req, res, next) => {
    try {
      const { citySellingPrice, overridePrice, allowedBandPercent, productId } = req.body;
      const product = await Product.findById(productId);
      if (!product) return next(Errors.notFound('Product'));

      if (citySellingPrice > product.mrp) {
        return next(
          Errors.validation([{ field: 'citySellingPrice', message: 'Selling price cannot exceed MRP' }])
        );
      }

      if (typeof overridePrice === 'number') {
        const minAllowed = Math.round(citySellingPrice * (1 - allowedBandPercent / 100) * 100) / 100;
        const maxAllowed = Math.round(citySellingPrice * (1 + allowedBandPercent / 100) * 100) / 100;
        if (overridePrice < minAllowed || overridePrice > maxAllowed) {
          return next(
            Errors.validation([
              {
                field: 'overridePrice',
                message: `Store override must be within ±${allowedBandPercent}% band (₹${minAllowed} – ₹${maxAllowed})`,
              },
            ])
          );
        }
      }

      const rule = await PriceRule.create({
        ...req.body,
        effectiveFrom: req.body.effectiveFrom ? new Date(req.body.effectiveFrom) : new Date(),
        effectiveTo: req.body.effectiveTo ? new Date(req.body.effectiveTo) : undefined,
        createdBy: req.user!.name,
      });

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'price_rule_created',
        objectType: 'PriceRule',
        objectId: rule.id,
        after: { productId, city: req.body.city, citySellingPrice, overridePrice },
        req,
      });

      res.status(201).json({ rule });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/inventory', requireAuth, requireModule('pricing_inventory'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.storeId === 'string' && req.query.storeId) {
      filter.storeId = req.query.storeId;
    }
    if (req.query.lowStock === 'true') {
      filter.$expr = { $lte: [{ $subtract: ['$onHand', '$reserved'] }, '$reorderLevel'] };
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const [items, total] = await Promise.all([
      InventoryItem.find(filter)
        .populate('storeId', 'name code city')
        .populate('productId', 'sku name brand packSize mrp sellingPrice')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      InventoryItem.countDocuments(filter),
    ]);

    res.json({ items, total, page, limit });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/inventory/:id/adjust',
  requireAuth,
  requireModule('pricing_inventory', true),
  validate({
    body: z.object({
      delta: z.number().int(),
      reason: mandatoryReasonSchema,
    }),
  }),
  async (req, res, next) => {
    try {
      const inv = await InventoryItem.findById(req.params.id);
      if (!inv) return next(Errors.notFound('InventoryItem'));

      const prevOnHand = inv.onHand;
      const nextOnHand = Math.max(inv.reserved, prevOnHand + req.body.delta);
      inv.onHand = nextOnHand;
      inv.lastCountedAt = new Date();
      await inv.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'inventory_adjusted',
        objectType: 'InventoryItem',
        objectId: inv.id,
        before: { onHand: prevOnHand },
        after: { onHand: nextOnHand },
        reason: req.body.reason,
        req,
      });

      res.json({ inventory: inv });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
