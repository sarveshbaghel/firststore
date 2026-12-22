import { Router } from 'express';
import { z } from 'zod';
import { GST_SLABS, PRODUCT_STATUSES } from '@firststore/shared';
import { Category, Product } from '../../models/Catalogue';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { Errors } from '../../utils/errors';
import { escapeRegex } from '../../utils/sanitize';
import { recordAudit } from '../../utils/audit';

const router = Router();

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z.string().trim().min(2).max(80).toLowerCase(),
  parentId: z.string().optional(),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  sortOrder: z.number().int().default(0),
});

const productSchema = z
  .object({
    sku: z.string().trim().min(2).max(40).toUpperCase(),
    barcode: z.string().trim().optional(),
    name: z.string().trim().min(3).max(120),
    brand: z.string().trim().min(1).max(80),
    description: z.string().optional(),
    categoryId: z.string().min(1),
    tags: z.array(z.string()).default([]),
    packSize: z.string().trim().min(1),
    unit: z.string().trim().min(1),
    mrp: z.number().positive(),
    sellingPrice: z.number().positive(),
    gstPercent: z.number().refine((v) => (GST_SLABS as readonly number[]).includes(v), {
      message: 'GST must be 0, 5, 12, 18, or 28',
    }),
    hsnCode: z.string().optional(),
    images: z.array(z.string()).default([]),
    isFood: z.boolean().default(false),
    vegFlag: z.enum(['veg', 'non_veg', 'egg']).optional(),
    shelfLifeDays: z.number().int().positive().optional(),
    returnPolicy: z.enum(['returnable', 'replace_only', 'non_returnable']).default('replace_only'),
    maxQuantityPerOrder: z.number().int().min(1).default(5),
    status: z.enum(PRODUCT_STATUSES).default('draft'),
  })
  .refine((data) => data.sellingPrice <= data.mrp, {
    message: 'Selling price cannot exceed MRP',
    path: ['sellingPrice'],
  });

router.get('/categories', async (_req, res, next) => {
  try {
    const items = await Category.find().sort({ level: 1, sortOrder: 1 }).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/categories',
  requireAuth,
  requireModule('catalogue', true),
  validate({ body: categorySchema }),
  async (req, res, next) => {
    try {
      const category = await Category.create(req.body);
      res.status(201).json({ category });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/products', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
    if (typeof req.query.categoryId === 'string' && req.query.categoryId) {
      filter.categoryId = req.query.categoryId;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = escapeRegex(req.query.search.trim());
      filter.$or = [
        { name: new RegExp(q, 'i') },
        { sku: new RegExp(q, 'i') },
        { brand: new RegExp(q, 'i') },
      ];
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const [items, total] = await Promise.all([
      Product.find(filter)
        .populate('categoryId', 'name slug')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    res.json({ items, total, page, limit });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/products',
  requireAuth,
  requireModule('catalogue', true),
  validate({ body: productSchema }),
  async (req, res, next) => {
    try {
      const product = await Product.create(req.body);
      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'product_created',
        objectType: 'Product',
        objectId: product.id,
        after: { sku: product.sku, name: product.name, sellingPrice: product.sellingPrice },
        req,
      });
      res.status(201).json({ product });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * PATCH /v1/catalogue/products/:id
 * Enforces optimistic locking via version field (PRD T-AD-07).
 */
router.patch(
  '/products/:id',
  requireAuth,
  requireModule('catalogue', true),
  async (req, res, next) => {
    try {
      const { version, ...updates } = req.body as { version?: number; [key: string]: unknown };
      const product = await Product.findById(req.params.id);
      if (!product) return next(Errors.notFound('Product'));

      if (typeof version === 'number' && product.version !== version) {
        return next(Errors.conflict('Changed by someone else. Please refresh and try again'));
      }

      if (
        typeof updates.sellingPrice === 'number' &&
        typeof (updates.mrp ?? product.mrp) === 'number' &&
        updates.sellingPrice > ((updates.mrp as number) ?? product.mrp)
      ) {
        return next(
          Errors.validation([{ field: 'sellingPrice', message: 'Selling price cannot exceed MRP' }])
        );
      }

      const before = { name: product.name, sellingPrice: product.sellingPrice, status: product.status };
      Object.assign(product, updates);
      product.version += 1;
      await product.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'product_updated',
        objectType: 'Product',
        objectId: product.id,
        before,
        after: { name: product.name, sellingPrice: product.sellingPrice, status: product.status },
        req,
      });

      res.json({ product });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
