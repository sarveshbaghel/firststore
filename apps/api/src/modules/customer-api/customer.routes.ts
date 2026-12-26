import { Router } from 'express';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import Razorpay from 'razorpay';
import { z } from 'zod';
import { phoneSchema } from '@firststore/shared';
import { Customer } from '../../models/Customer';
import { Store } from '../../models/Store';
import { Category, Product } from '../../models/Catalogue';
import { InventoryItem } from '../../models/InventoryItem';
import { Banner, Coupon } from '../../models/Promotion';
import { Order } from '../../models/Order';
import { Refund } from '../../models/Refund';
import { SupportTicket } from '../../models/SupportTicket';
import { ConsentRecord } from '../../models/Compliance';
import { Franchise } from '../../models/Franchise';
import { ProductReview } from '../../models/Growth';
import { CustomerFeedback } from '../../models/CustomerFeedback';
import { allowDevOtp, env } from '../../config/env';
import { Errors } from '../../utils/errors';
import { validate } from '../../middleware/validate';
import { requireCustomerAuth } from '../../middleware/auth';
import { idempotencyGuard } from '../../middleware/idempotency';
import { getIO } from '../../realtime/socket';
import { issueTokenPair, revokeRefreshToken, rotateRefreshToken } from '../../utils/tokens';
import { verifyFirebaseIdToken } from '../../utils/firebaseAuth';
import { withTransaction } from '../../utils/dbTx';
import { paymentProvider } from '../../services/paymentProvider';
import { storageProvider } from '../../services/storageProvider';

const router = Router();
const customerAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

/**
 * POST /v1/customer/auth/send-otp
 */
router.post(
  '/auth/send-otp',
  customerAuthLimiter,
  validate({ body: z.object({ phone: phoneSchema }) }),
  async (req, res, next) => {
    try {
      const { phone } = req.body;
      let customer = await Customer.findOne({ phone });
      if (!customer) {
        customer = await Customer.create({
          name: 'FirstStore Guest',
          phone,
          city: 'Jaipur',
          referralCode: `FS${phone.slice(-6)}`,
        });
      }

      if (customer.otpLockUntil && customer.otpLockUntil > new Date()) {
        return next(
          Errors.locked('Too many wrong OTP attempts. Please try again after 15 minutes')
        );
      }

      const otp = !allowDevOtp
        ? Math.floor(100000 + Math.random() * 900000).toString()
        : '123456';

      customer.pendingOtp = otp;
      customer.pendingOtpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
      await customer.save();

      res.json({
        sent: true,
        expiresInSeconds: 300,
        ...(allowDevOtp ? { devOtp: otp } : {}),
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/refresh',
  customerAuthLimiter,
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken, 'customer', async (id) => {
        const cust = await Customer.findById(id).lean();
        if (!cust || cust.isBlocked) return null;
        return { id: cust._id.toString(), phone: cust.phone, name: cust.name, type: 'customer' };
      });
      res.json(tokens);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/firebase',
  customerAuthLimiter,
  validate({ body: z.object({ idToken: z.string().min(20) }) }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      let customer = fb.phone
        ? await Customer.findOne({ phone: fb.phone })
        : fb.email
        ? await Customer.findOne({ email: fb.email })
        : null;

      if (!customer) {
        const fallbackPhone = fb.phone || `99${Date.now().toString().slice(-8)}`;
        customer = await Customer.create({
          name: fb.name || 'FirstStore Customer',
          phone: fallbackPhone,
          email: fb.email,
          city: 'Jaipur',
          referralCode: `FS${fallbackPhone.slice(-6)}`,
        });
      }

      if (customer.isBlocked) {
        return next(Errors.forbidden(customer.blockReason || 'Your account is blocked'));
      }

      const { accessToken, refreshToken } = await issueTokenPair(customer.id, 'customer', {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
        type: 'customer',
      });

      res.json({
        accessToken,
        refreshToken,
        isNewUser: customer.name === 'FirstStore Guest',
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          walletBalance: customer.walletBalance,
          referralCode: customer.referralCode,
          language: customer.language,
          addresses: customer.addresses,
          notificationPrefs: customer.notificationPrefs,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/auth/logout', async (req, res, next) => {
  try {
    if (typeof req.body?.refreshToken === 'string') {
      await revokeRefreshToken(req.body.refreshToken);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/customer/auth/verify-otp
 */
router.post(
  '/auth/verify-otp',
  customerAuthLimiter,
  validate({
    body: z.object({
      phone: phoneSchema,
      otp: z.string().regex(/^\d{6}$/, 'Enter a 6-digit OTP'),
    }),
  }),
  async (req, res, next) => {
    try {
      const { phone, otp } = req.body;
      const customer = await Customer.findOne({ phone });
      if (!customer) return next(Errors.notFound('Customer'));

      if (customer.otpLockUntil && customer.otpLockUntil > new Date()) {
        return next(Errors.locked('Account locked for 15 minutes due to 5 wrong OTP attempts'));
      }

      if (
        !customer.pendingOtp ||
        !customer.pendingOtpExpiresAt ||
        customer.pendingOtpExpiresAt < new Date()
      ) {
        return next(Errors.badRequest('OTP expired. Resend'));
      }

      if (customer.pendingOtp !== otp) {
        customer.failedOtpAttempts += 1;
        const left = Math.max(0, 5 - customer.failedOtpAttempts);
        if (customer.failedOtpAttempts >= 5) {
          customer.otpLockUntil = new Date(Date.now() + 15 * 60 * 1000);
        }
        await customer.save();
        return next(
          Errors.unauthorized(
            left === 0
              ? 'Account locked for 15 minutes due to 5 wrong OTP attempts'
              : `Incorrect OTP. ${left} attempts left`
          )
        );
      }

      customer.pendingOtp = undefined;
      customer.pendingOtpExpiresAt = undefined;
      customer.failedOtpAttempts = 0;
      customer.otpLockUntil = undefined;
      await customer.save();

      const { accessToken, refreshToken } = await issueTokenPair(customer.id, 'customer', {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
        type: 'customer',
      });

      res.json({
        accessToken,
        refreshToken,
        isNewUser: customer.name === 'FirstStore Guest',
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          walletBalance: customer.walletBalance,
          referralCode: customer.referralCode,
          language: customer.language,
          addresses: customer.addresses,
          notificationPrefs: customer.notificationPrefs,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/refresh',
  customerAuthLimiter,
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken, 'customer', async (id) => {
        const cust = await Customer.findById(id).lean();
        if (!cust || cust.isBlocked) return null;
        return { id: cust._id.toString(), phone: cust.phone, name: cust.name, type: 'customer' };
      });
      res.json(tokens);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/firebase',
  customerAuthLimiter,
  validate({ body: z.object({ idToken: z.string().min(20) }) }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      let customer = fb.phone
        ? await Customer.findOne({ phone: fb.phone })
        : fb.email
        ? await Customer.findOne({ email: fb.email })
        : null;

      if (!customer) {
        const fallbackPhone = fb.phone || `99${Date.now().toString().slice(-8)}`;
        customer = await Customer.create({
          name: fb.name || 'FirstStore Customer',
          phone: fallbackPhone,
          email: fb.email,
          city: 'Jaipur',
          referralCode: `FS${fallbackPhone.slice(-6)}`,
        });
      }

      if (customer.isBlocked) {
        return next(Errors.forbidden(customer.blockReason || 'Your account is blocked'));
      }

      const { accessToken, refreshToken } = await issueTokenPair(customer.id, 'customer', {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
        type: 'customer',
      });

      res.json({
        accessToken,
        refreshToken,
        isNewUser: customer.name === 'FirstStore Guest',
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          walletBalance: customer.walletBalance,
          referralCode: customer.referralCode,
          language: customer.language,
          addresses: customer.addresses,
          notificationPrefs: customer.notificationPrefs,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/auth/logout', async (req, res, next) => {
  try {
    if (typeof req.body?.refreshToken === 'string') {
      await revokeRefreshToken(req.body.refreshToken);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/profile', requireCustomerAuth, async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.customer!.id)
      .select('-pendingOtp -failedOtpAttempts')
      .lean();
    if (!customer) return next(Errors.notFound('Customer'));
    res.json({ customer });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/profile',
  requireCustomerAuth,
  validate({
    body: z.object({
      name: z.string().trim().min(2).max(50).optional(),
      email: z.string().email().optional().or(z.literal('')),
      language: z.enum(['en', 'hi']).optional(),
      notificationPrefs: z
        .object({ offers: z.boolean(), reminders: z.boolean() })
        .optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const customer = await Customer.findByIdAndUpdate(req.customer!.id, req.body, {
        new: true,
      }).select('-pendingOtp');
      res.json({ customer });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/refresh',
  customerAuthLimiter,
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken, 'customer', async (id) => {
        const cust = await Customer.findById(id).lean();
        if (!cust || cust.isBlocked) return null;
        return { id: cust._id.toString(), phone: cust.phone, name: cust.name, type: 'customer' };
      });
      res.json(tokens);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/firebase',
  customerAuthLimiter,
  validate({ body: z.object({ idToken: z.string().min(20) }) }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      let customer = fb.phone
        ? await Customer.findOne({ phone: fb.phone })
        : fb.email
        ? await Customer.findOne({ email: fb.email })
        : null;

      if (!customer) {
        const fallbackPhone = fb.phone || `99${Date.now().toString().slice(-8)}`;
        customer = await Customer.create({
          name: fb.name || 'FirstStore Customer',
          phone: fallbackPhone,
          email: fb.email,
          city: 'Jaipur',
          referralCode: `FS${fallbackPhone.slice(-6)}`,
        });
      }

      if (customer.isBlocked) {
        return next(Errors.forbidden(customer.blockReason || 'Your account is blocked'));
      }

      const { accessToken, refreshToken } = await issueTokenPair(customer.id, 'customer', {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
        type: 'customer',
      });

      res.json({
        accessToken,
        refreshToken,
        isNewUser: customer.name === 'FirstStore Guest',
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          walletBalance: customer.walletBalance,
          referralCode: customer.referralCode,
          language: customer.language,
          addresses: customer.addresses,
          notificationPrefs: customer.notificationPrefs,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/auth/logout', async (req, res, next) => {
  try {
    if (typeof req.body?.refreshToken === 'string') {
      await revokeRefreshToken(req.body.refreshToken);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/addresses',
  requireCustomerAuth,
  validate({
    body: z.object({
      label: z.enum(['home', 'work', 'other']).default('home'),
      house: z.string().trim().min(1, 'House / Flat is required'),
      street: z.string().optional(),
      landmark: z.string().optional(),
      receiverName: z.string().optional(),
      receiverPhone: z.string().optional(),
      city: z.string().trim().min(2),
      lat: z.number(),
      lng: z.number(),
      isDefault: z.boolean().default(true),
    }),
  }),
  async (req, res, next) => {
    try {
      const customer = await Customer.findById(req.customer!.id);
      if (!customer) return next(Errors.notFound('Customer'));

      if (req.body.isDefault) {
        customer.addresses.forEach((a) => {
          a.isDefault = false;
        });
      }
      customer.addresses.push(req.body);
      await customer.save();
      res.status(201).json({ addresses: customer.addresses });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/refresh',
  customerAuthLimiter,
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken, 'customer', async (id) => {
        const cust = await Customer.findById(id).lean();
        if (!cust || cust.isBlocked) return null;
        return { id: cust._id.toString(), phone: cust.phone, name: cust.name, type: 'customer' };
      });
      res.json(tokens);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/firebase',
  customerAuthLimiter,
  validate({ body: z.object({ idToken: z.string().min(20) }) }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      let customer = fb.phone
        ? await Customer.findOne({ phone: fb.phone })
        : fb.email
        ? await Customer.findOne({ email: fb.email })
        : null;

      if (!customer) {
        const fallbackPhone = fb.phone || `99${Date.now().toString().slice(-8)}`;
        customer = await Customer.create({
          name: fb.name || 'FirstStore Customer',
          phone: fallbackPhone,
          email: fb.email,
          city: 'Jaipur',
          referralCode: `FS${fallbackPhone.slice(-6)}`,
        });
      }

      if (customer.isBlocked) {
        return next(Errors.forbidden(customer.blockReason || 'Your account is blocked'));
      }

      const { accessToken, refreshToken } = await issueTokenPair(customer.id, 'customer', {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
        type: 'customer',
      });

      res.json({
        accessToken,
        refreshToken,
        isNewUser: customer.name === 'FirstStore Guest',
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          walletBalance: customer.walletBalance,
          referralCode: customer.referralCode,
          language: customer.language,
          addresses: customer.addresses,
          notificationPrefs: customer.notificationPrefs,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/auth/logout', async (req, res, next) => {
  try {
    if (typeof req.body?.refreshToken === 'string') {
      await revokeRefreshToken(req.body.refreshToken);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/addresses/:addrId', requireCustomerAuth, async (req, res, next) => {
  try {
    const customer = await Customer.findById(req.customer!.id);
    if (!customer) return next(Errors.notFound('Customer'));
    if (customer.addresses.length <= 1) {
      return next(Errors.badRequest('Cannot delete the only address'));
    }
    customer.addresses = customer.addresses.filter(
      (a) => a._id?.toString() !== req.params.addrId
    );
    await customer.save();
    res.json({ addresses: customer.addresses });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/customer/delete-account
 * Blocked while an open order exists (PRD 17.8 & T-CU-10).
 */
router.post('/delete-account', requireCustomerAuth, async (req, res, next) => {
  try {
    const openOrder = await Order.findOne({
      customerId: req.customer!.id,
      status: {
        $in: [
          'placed',
          'accepted_by_store',
          'packing',
          'packed',
          'rider_assigned',
          'picked_up',
          'out_for_delivery',
        ],
      },
    });
    if (openOrder) {
      return next(Errors.badRequest('Cannot delete account while an order is open'));
    }

    await Customer.findByIdAndUpdate(req.customer!.id, {
      name: 'Deleted User',
      email: undefined,
      isAnonymised: true,
      addresses: [],
    });

    res.json({ deleted: true });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /v1/customer/home?storeId=...
 */
router.get('/home', async (req, res, next) => {
  try {
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const store = storeId
      ? await Store.findById(storeId).lean()
      : await Store.findOne({ status: { $in: ['open', 'busy'] } }).lean();

    if (!store) {
      return res.json({ store: null, banners: [], categories: [], rails: {} });
    }

    const [banners, categories, invRows] = await Promise.all([
      Banner.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
      Category.find({ isActive: true, level: 1 }).sort({ sortOrder: 1 }).lean(),
      InventoryItem.find({ storeId: store._id, isAvailable: true })
        .populate('productId')
        .limit(200)
        .lean(),
    ]);

    const availableProducts = invRows
      .filter((i) => i.productId && (i.productId as unknown as { status: string }).status === 'active')
      .map((i) => {
        const p = i.productId as unknown as Record<string, unknown> & {
          mrp: number;
          sellingPrice: number;
        };
        return {
          ...p,
          stockAvailable: Math.max(0, i.onHand - i.reserved),
        };
      });

    const catIdsWithStock = new Set(
      availableProducts.map((p) => String((p as { categoryId?: unknown }).categoryId))
    );
    const activeCategories = categories.filter((c) => catIdsWithStock.has(c._id.toString()));

    const deals = availableProducts.filter((p) => p.mrp > p.sellingPrice).slice(0, 12);
    const trending = availableProducts.slice(0, 12);
    const essentials = availableProducts.slice(12, 24);
    const allProducts = availableProducts;

    res.json({
      store: {
        id: store._id,
        name: store.name,
        code: store.code,
        city: store.city,
        status: store.status,
        etaMins: (store.packingTimeTargetMins || 3) + 9 + (store.status === 'busy' ? store.busyExtraMins || 10 : 0),
        minOrderValue: store.minOrderValue,
        deliveryFee: store.deliveryFee,
        freeDeliveryThreshold: store.freeDeliveryThreshold,
      },
      banners,
      categories: activeCategories,
      rails: {
        trending,
        deals,
        essentials,
        allProducts,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /v1/customer/products
 */
router.get('/products', async (req, res, next) => {
  try {
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'relevance';
    const vegOnly = req.query.vegOnly === 'true';
    const inOffer = req.query.inOffer === 'true';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = 20;

    const filter: Record<string, unknown> = { status: 'active' };
    if (categoryId) filter.categoryId = categoryId;
    if (vegOnly) filter.vegFlag = 'veg';
    if (inOffer) filter.$expr = { $lt: ['$sellingPrice', '$mrp'] };
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { nameHi: regex }, { brand: regex }, { tags: regex }];
    }

    const sortObj: Record<string, 1 | -1> =
      sort === 'price_asc'
        ? { sellingPrice: 1 }
        : sort === 'price_desc'
          ? { sellingPrice: -1 }
          : { createdAt: -1 };

    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort(sortObj)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    let invMap = new Map<string, number>();
    if (storeId && products.length > 0) {
      const inv = await InventoryItem.find({
        storeId,
        productId: { $in: products.map((p) => p._id) },
      }).lean();
      invMap = new Map(
        inv.map((i) => [i.productId.toString(), i.isAvailable ? Math.max(0, i.onHand - i.reserved) : 0])
      );
    }

    const items = products.map((p) => ({
      ...p,
      stockAvailable: storeId ? (invMap.get(p._id.toString()) ?? 0) : 25,
    }));

    res.json({ items, total, page, hasMore: page * limit < total });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:id', async (req, res, next) => {
  try {
    const storeId = typeof req.query.storeId === 'string' ? req.query.storeId : undefined;
    const product = await Product.findById(req.params.id).populate('categoryId', 'name nameHi').lean();
    if (!product) return next(Errors.notFound('Product'));

    let stockAvailable = 25;
    if (storeId) {
      const inv = await InventoryItem.findOne({ storeId, productId: product._id }).lean();
      stockAvailable = inv && inv.isAvailable ? Math.max(0, inv.onHand - inv.reserved) : 0;
    }

    const similar = await Product.find({
      categoryId: product.categoryId,
      _id: { $ne: product._id },
      status: 'active',
    })
      .limit(10)
      .lean();

    res.json({ product: { ...product, stockAvailable }, similar });
  } catch (err) {
    next(err);
  }
});

router.get('/coupons', async (_req, res, next) => {
  try {
    const now = new Date();
    const items = await Coupon.find({
      isActive: true,
      validFrom: { $lte: now },
      validTo: { $gte: now },
    }).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/customer/cart/validate
 * Re-validates stock, prices, fees, and coupon rules on the server (PRD 12.9, 17.5, T-CU-03, T-CU-04).
 */
router.post('/cart/validate', async (req, res, next) => {
  try {
    const { storeId, items = [], couponCode, tip = 0 } = req.body as {
      storeId: string;
      items: { productId: string; qty: number }[];
      couponCode?: string;
      tip?: number;
    };

    const store = await Store.findById(storeId).lean();
    if (!store) return next(Errors.notFound('Store'));

    const productIds = items.map((i) => i.productId);
    const [products, invRows] = await Promise.all([
      Product.find({ _id: { $in: productIds } }).lean(),
      InventoryItem.find({ storeId, productId: { $in: productIds } }).lean(),
    ]);

    const prodMap = new Map(products.map((p) => [p._id.toString(), p]));
    const invMap = new Map(invRows.map((i) => [i.productId.toString(), i]));

    let itemTotal = 0;
    let mrpTotal = 0;
    let gstTotal = 0;
    const availableItems = [];
    const unavailableItems = [];

    for (const row of items) {
      const p = prodMap.get(row.productId);
      const inv = invMap.get(row.productId);
      const avail = inv && inv.isAvailable ? Math.max(0, inv.onHand - inv.reserved) : 0;

      if (!p || p.status !== 'active' || avail < row.qty) {
        unavailableItems.push({
          productId: row.productId,
          name: p?.name ?? 'Item',
          availableQty: avail,
        });
        continue;
      }

      const lineTotal = p.sellingPrice * row.qty;
      itemTotal += lineTotal;
      mrpTotal += p.mrp * row.qty;
      gstTotal += Math.round((lineTotal * p.gstPercent) / (100 + p.gstPercent));
      availableItems.push({
        productId: p._id,
        name: p.name,
        packSize: p.packSize,
        qty: row.qty,
        mrp: p.mrp,
        sellingPrice: p.sellingPrice,
        image: p.images[0],
      });
    }

    let couponDiscount = 0;
    let couponError: string | null = null;
    if (couponCode && couponCode.trim()) {
      const coupon = await Coupon.findOne({
        code: couponCode.trim().toUpperCase(),
        isActive: true,
      }).lean();

      if (!coupon || coupon.validTo < new Date()) {
        couponError = 'This coupon cannot be applied to your cart';
      } else if (itemTotal < coupon.minCartValue) {
        const shortfall = Math.ceil(coupon.minCartValue - itemTotal);
        couponError = `Add ₹${shortfall} more to use this coupon`;
      } else {
        if (coupon.type === 'flat') couponDiscount = coupon.value;
        else if (coupon.type === 'percent') {
          const raw = Math.round((itemTotal * coupon.value) / 100);
          couponDiscount = coupon.maxDiscount > 0 ? Math.min(raw, coupon.maxDiscount) : raw;
        }
      }
    }

    const deliveryFee =
      itemTotal === 0
        ? 0
        : itemTotal >= store.freeDeliveryThreshold || couponCode?.toUpperCase() === 'FREEDEL'
          ? 0
          : store.deliveryFee;
    const handlingFee = itemTotal > 0 ? 5 : 0;
    const discount = Math.max(0, mrpTotal - itemTotal);
    const grandTotal = Math.max(
      0,
      Math.round(itemTotal - couponDiscount + deliveryFee + handlingFee + tip)
    );

    res.json({
      storeOpen: ['open', 'busy'].includes(store.status),
      minOrderValue: store.minOrderValue,
      freeDeliveryThreshold: store.freeDeliveryThreshold,
      availableItems,
      unavailableItems,
      couponDiscount,
      couponError,
      bill: {
        itemTotal,
        discount,
        couponDiscount,
        deliveryFee,
        handlingFee,
        surgeFee: 0,
        gstTotal,
        tip,
        grandTotal,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/customer/payments/razorpay-order
 * Creates a Razorpay order for prepaid checkout.
 */
router.post(
  '/payments/razorpay-order',
  requireCustomerAuth,
  idempotencyGuard,
  validate({ body: z.object({ amount: z.number().positive() }) }),
  async (req, res, next) => {
    try {
      const order = await paymentProvider.createOrder(req.body.amount, `fs_${Date.now()}`);
      res.json({
        orderId: order.orderId,
        amount: order.amountPaise,
        currency: order.currency,
        keyId: order.keyId,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/refresh',
  customerAuthLimiter,
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken, 'customer', async (id) => {
        const cust = await Customer.findById(id).lean();
        if (!cust || cust.isBlocked) return null;
        return { id: cust._id.toString(), phone: cust.phone, name: cust.name, type: 'customer' };
      });
      res.json(tokens);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/firebase',
  customerAuthLimiter,
  validate({ body: z.object({ idToken: z.string().min(20) }) }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      let customer = fb.phone
        ? await Customer.findOne({ phone: fb.phone })
        : fb.email
        ? await Customer.findOne({ email: fb.email })
        : null;

      if (!customer) {
        const fallbackPhone = fb.phone || `99${Date.now().toString().slice(-8)}`;
        customer = await Customer.create({
          name: fb.name || 'FirstStore Customer',
          phone: fallbackPhone,
          email: fb.email,
          city: 'Jaipur',
          referralCode: `FS${fallbackPhone.slice(-6)}`,
        });
      }

      if (customer.isBlocked) {
        return next(Errors.forbidden(customer.blockReason || 'Your account is blocked'));
      }

      const { accessToken, refreshToken } = await issueTokenPair(customer.id, 'customer', {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
        type: 'customer',
      });

      res.json({
        accessToken,
        refreshToken,
        isNewUser: customer.name === 'FirstStore Guest',
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          walletBalance: customer.walletBalance,
          referralCode: customer.referralCode,
          language: customer.language,
          addresses: customer.addresses,
          notificationPrefs: customer.notificationPrefs,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/auth/logout', async (req, res, next) => {
  try {
    if (typeof req.body?.refreshToken === 'string') {
      await revokeRefreshToken(req.body.refreshToken);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /v1/customer/orders
 * Authenticated idempotent checkout (PRD 12.10, 17.6, T-CU-05).
 */
router.post(
  '/orders',
  requireCustomerAuth,
  idempotencyGuard,
  validate({
    body: z.object({
      storeId: z.string().min(1),
      deliveryAddress: z.object({
        house: z.string().min(1),
        street: z.string().optional(),
        landmark: z.string().optional(),
        city: z.string().min(2),
        lat: z.number(),
        lng: z.number(),
      }),
      items: z.array(z.object({ productId: z.string(), qty: z.number().int().min(1) })).min(1),
      paymentMode: z.enum(['upi', 'card', 'netbanking', 'wallet', 'cod']),
      couponCode: z.string().optional(),
      useWallet: z.boolean().default(false),
      instructions: z.string().optional(),
      leaveAtDoor: z.boolean().default(false),
      tip: z.number().min(0).default(0),
      razorpayPayment: z
        .object({
          razorpay_order_id: z.string(),
          razorpay_payment_id: z.string(),
          razorpay_signature: z.string(),
        })
        .optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      if (req.body.razorpayPayment && env.RAZORPAY_KEY_SECRET) {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
          req.body.razorpayPayment;
        const expected = crypto
          .createHmac('sha256', env.RAZORPAY_KEY_SECRET)
          .update(`${razorpay_order_id}|${razorpay_payment_id}`)
          .digest('hex');
        if (expected !== razorpay_signature) {
          return next(Errors.badRequest('Payment signature verification failed'));
        }
      }
      const customer = await Customer.findById(req.customer!.id);
      if (!customer) return next(Errors.notFound('Customer'));
      if (customer.isBlocked) return next(Errors.forbidden('Your account is blocked'));

      if (req.body.paymentMode === 'cod') {
        const codRefusals = await Order.countDocuments({
          customerId: customer._id,
          status: 'delivery_failed',
          'deliveryFailure.reason': 'customer_refused',
        });
        if (codRefusals >= 3) {
          return next(
            Errors.forbidden('COD disabled due to repeated refusals. Please pay online.')
          );
        }
      }

      const store = await Store.findById(req.body.storeId);
      if (!store || !['open', 'busy'].includes(store.status)) {
        return next(Errors.badRequest('The store is closed now'));
      }

      const productIds = req.body.items.map((i: { productId: string }) => i.productId);
      const products = await Product.find({ _id: { $in: productIds }, status: 'active' }).lean();
      const prodMap = new Map(products.map((p) => [p._id.toString(), p]));

      let itemTotal = 0;
      let mrpTotal = 0;
      let gstTotal = 0;
      const orderItems = [];
      const reservedItems: { productId: typeof store._id; qty: number }[] = [];

      const rollbackReserved = async () => {
        for (const r of reservedItems) {
          await InventoryItem.updateOne(
            { storeId: store._id, productId: r.productId },
            { $inc: { reserved: -r.qty } }
          );
        }
      };

      for (const reqItem of req.body.items as { productId: string; qty: number }[]) {
        const prod = prodMap.get(reqItem.productId);
        if (!prod) {
          await rollbackReserved();
          return next(Errors.badRequest('Some items are no longer available'));
        }

        const inv = await InventoryItem.findOneAndUpdate(
          {
            storeId: store._id,
            productId: prod._id,
            isAvailable: true,
            $expr: { $gte: [{ $subtract: ['$onHand', '$reserved'] }, reqItem.qty] },
          },
          { $inc: { reserved: reqItem.qty } },
          { new: true }
        );
        if (!inv) {
          await rollbackReserved();
          return next(Errors.conflict(`${prod.name} just went out of stock`));
        }
        reservedItems.push({ productId: prod._id as typeof store._id, qty: reqItem.qty });

        const lineTotal = prod.sellingPrice * reqItem.qty;
        itemTotal += lineTotal;
        mrpTotal += prod.mrp * reqItem.qty;
        gstTotal += Math.round((lineTotal * prod.gstPercent) / (100 + prod.gstPercent));
        orderItems.push({
          productId: prod._id,
          sku: prod.sku,
          name: prod.name,
          packSize: prod.packSize,
          qty: reqItem.qty,
          mrp: prod.mrp,
          unitPrice: prod.sellingPrice,
          gstPercent: prod.gstPercent,
          status: 'pending' as const,
        });
      }

      if (itemTotal < store.minOrderValue) {
        await rollbackReserved();
        return next(Errors.badRequest(`Minimum order value is ₹${store.minOrderValue}`));
      }

      let couponDiscount = 0;
      if (req.body.couponCode) {
        const coupon = await Coupon.findOne({
          code: req.body.couponCode.toUpperCase(),
          isActive: true,
        });
        if (coupon && itemTotal >= coupon.minCartValue) {
          if (coupon.type === 'flat') couponDiscount = coupon.value;
          else if (coupon.type === 'percent') {
            const raw = Math.round((itemTotal * coupon.value) / 100);
            couponDiscount = coupon.maxDiscount > 0 ? Math.min(raw, coupon.maxDiscount) : raw;
          }
          coupon.usedCount += 1;
          await coupon.save();
        }
      }

      const deliveryFee = itemTotal >= store.freeDeliveryThreshold ? 0 : store.deliveryFee;
      const handlingFee = 5;
      const rawTotal = Math.max(
        0,
        Math.round(itemTotal - couponDiscount + deliveryFee + handlingFee + req.body.tip)
      );

      if (req.body.paymentMode === 'cod' && rawTotal > 2000) {
        return next(Errors.badRequest('Cash on delivery is limited to ₹2,000'));
      }

      let walletUsed = 0;
      if (req.body.useWallet && customer.walletBalance > 0) {
        walletUsed = Math.min(customer.walletBalance, rawTotal);
        customer.walletBalance -= walletUsed;
        customer.walletHistory.push({
          amount: walletUsed,
          type: 'debit',
          reason: 'Order checkout',
          actor: 'customer',
          at: new Date(),
        });
        await customer.save();
      }

      const grandTotal = rawTotal;
      const orderNumber = `FS-${Date.now().toString().slice(-8)}`;
      const etaMins =
        (store.packingTimeTargetMins || 3) +
        9 +
        (store.status === 'busy' ? store.busyExtraMins || 10 : 0);

      const order = await Order.create({
        orderNumber,
        customerId: customer._id,
        customerName: customer.name,
        customerPhone: customer.phone,
        storeId: store._id,
        deliveryAddress: req.body.deliveryAddress,
        items: orderItems,
        bill: {
          itemTotal,
          discount: Math.max(0, mrpTotal - itemTotal),
          couponDiscount,
          deliveryFee,
          handlingFee,
          surgeFee: 0,
          gstTotal,
          tip: req.body.tip,
          walletUsed,
          grandTotal,
        },
        couponCode: req.body.couponCode,
        instructions: req.body.instructions,
        leaveAtDoor: req.body.leaveAtDoor,
        paymentMode: req.body.paymentMode,
        paymentStatus: req.body.paymentMode === 'cod' ? 'pending' : 'paid',
        status: 'placed',
        handoverCode: Math.floor(1000 + Math.random() * 9000).toString(),
        deliveryOtp: Math.floor(1000 + Math.random() * 9000).toString(),
        etaAt: new Date(Date.now() + etaMins * 60 * 1000),
        timeline: [{ status: 'placed', actor: 'customer', at: new Date() }],
        idempotencyKey:
          typeof req.headers['idempotency-key'] === 'string'
            ? req.headers['idempotency-key']
            : undefined,
      });

      getIO()?.to('admin').emit('order:created', { orderId: order.id, orderNumber });
      getIO()?.to(`store:${store.id}`).emit('order:new', { order });

      res.status(201).json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/refresh',
  customerAuthLimiter,
  validate({ body: z.object({ refreshToken: z.string().min(10) }) }),
  async (req, res, next) => {
    try {
      const tokens = await rotateRefreshToken(req.body.refreshToken, 'customer', async (id) => {
        const cust = await Customer.findById(id).lean();
        if (!cust || cust.isBlocked) return null;
        return { id: cust._id.toString(), phone: cust.phone, name: cust.name, type: 'customer' };
      });
      res.json(tokens);
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/auth/firebase',
  customerAuthLimiter,
  validate({ body: z.object({ idToken: z.string().min(20) }) }),
  async (req, res, next) => {
    try {
      const fb = await verifyFirebaseIdToken(req.body.idToken);
      let customer = fb.phone
        ? await Customer.findOne({ phone: fb.phone })
        : fb.email
        ? await Customer.findOne({ email: fb.email })
        : null;

      if (!customer) {
        const fallbackPhone = fb.phone || `99${Date.now().toString().slice(-8)}`;
        customer = await Customer.create({
          name: fb.name || 'FirstStore Customer',
          phone: fallbackPhone,
          email: fb.email,
          city: 'Jaipur',
          referralCode: `FS${fallbackPhone.slice(-6)}`,
        });
      }

      if (customer.isBlocked) {
        return next(Errors.forbidden(customer.blockReason || 'Your account is blocked'));
      }

      const { accessToken, refreshToken } = await issueTokenPair(customer.id, 'customer', {
        id: customer.id,
        phone: customer.phone,
        name: customer.name,
        type: 'customer',
      });

      res.json({
        accessToken,
        refreshToken,
        isNewUser: customer.name === 'FirstStore Guest',
        customer: {
          id: customer.id,
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          walletBalance: customer.walletBalance,
          referralCode: customer.referralCode,
          language: customer.language,
          addresses: customer.addresses,
          notificationPrefs: customer.notificationPrefs,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/auth/logout', async (req, res, next) => {
  try {
    if (typeof req.body?.refreshToken === 'string') {
      await revokeRefreshToken(req.body.refreshToken);
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', requireCustomerAuth, async (req, res, next) => {
  try {
    const items = await Order.find({ customerId: req.customer!.id })
      .populate('storeId', 'name code city address')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id', requireCustomerAuth, async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.customer!.id })
      .populate('storeId', 'name code city address')
      .populate('riderId', 'name phone rating vehicleNumber location')
      .lean();
    if (!order) return next(Errors.notFound('Order'));
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:id/cancel', requireCustomerAuth, async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.customer!.id });
    if (!order) return next(Errors.notFound('Order'));

    // Cancel allowed only until packed (PRD 12.11 & T-CU-07)
    if (!['placed', 'accepted_by_store', 'packing'].includes(order.status)) {
      return next(Errors.badRequest('Order is already packed and cannot be cancelled'));
    }

    order.status = 'cancelled_by_customer';
    order.timeline.push({
      status: 'cancelled_by_customer',
      actor: 'customer',
      reason: req.body.reason || 'Cancelled by customer',
      at: new Date(),
    });
    await order.save();

    // Release reserved stock
    for (const item of order.items) {
      await InventoryItem.updateOne(
        { storeId: order.storeId, productId: item.productId },
        { $inc: { reserved: -item.qty } }
      );
    }

    getIO()?.to(`order:${order.id}`).emit('order:status', { status: order.status });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:id/rate', requireCustomerAuth, async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.customer!.id });
    if (!order) return next(Errors.notFound('Order'));
    if (order.status !== 'delivered') {
      return next(Errors.badRequest('Only delivered orders can be rated'));
    }
    if (order.deliveredAt && Date.now() - order.deliveredAt.getTime() > 48 * 60 * 60 * 1000) {
      return next(Errors.badRequest('Rating window (48 hours) has expired'));
    }

    order.rating = {
      deliveryStars: Number(req.body.deliveryStars) || 5,
      itemStars: Number(req.body.itemStars) || 5,
      tags: Array.isArray(req.body.tags) ? req.body.tags : [],
      comment: req.body.comment,
      ratedAt: new Date(),
    };
    await order.save();
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:id/issue', requireCustomerAuth, async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.customer!.id });
    if (!order) return next(Errors.notFound('Order'));

    const attachments: string[] = [];
    if (typeof req.body.photo === 'string' && req.body.photo.startsWith('data:')) {
      const stored = await storageProvider.putDataUrl(req.body.photo, `ticket-${order.orderNumber}`);
      attachments.push(storageProvider.getSignedPath(stored.key, 3600));
    }

    const ticket = await SupportTicket.create({
      ticketNumber: `TKT-${Date.now().toString().slice(-6)}`,
      customerId: req.customer!.id,
      customerName: req.customer!.name,
      customerPhone: req.customer!.phone,
      orderId: order._id,
      orderNumber: order.orderNumber,
      category: req.body.category || 'missing_item',
      priority: 'high',
      channel: 'chat',
      status: 'open',
      slaDueAt: new Date(Date.now() + 5 * 60 * 1000),
      attachments,
      messages: [
        {
          sender: req.customer!.name,
          text: req.body.description || 'Reported an issue with the order',
          at: new Date(),
        },
      ],
    });

    const refund = await Refund.create({
      refundNumber: `RFD-${Date.now().toString().slice(-6)}`,
      orderId: order._id,
      orderNumber: order.orderNumber,
      customerId: req.customer!.id,
      customerName: req.customer!.name,
      customerPhone: req.customer!.phone,
      storeId: order.storeId,
      amount: Math.min(order.bill.grandTotal, Number(req.body.amount) || order.bill.grandTotal),
      type: 'partial',
      reason: req.body.category || 'missing_item',
      reasonNote: req.body.description,
      destination: 'original_method',
      status: 'requested',
      requestedBy: 'customer',
      ticketId: ticket._id,
    });

    res.status(201).json({ ticket, refund });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/orders/:id/retry-payment',
  requireCustomerAuth,
  idempotencyGuard,
  validate({
    body: z.object({
      razorpay_order_id: z.string(),
      razorpay_payment_id: z.string(),
      razorpay_signature: z.string(),
    }),
  }),
  async (req, res, next) => {
    try {
      const order = await Order.findOne({ _id: req.params.id, customerId: req.customer!.id });
      if (!order) return next(Errors.notFound('Order'));
      if (order.paymentStatus === 'paid') {
        res.json({ order });
        return;
      }
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
      if (!paymentProvider.verifyPaymentSignature(razorpay_order_id, razorpay_payment_id, razorpay_signature)) {
        return next(Errors.badRequest('Payment signature verification failed'));
      }
      order.paymentStatus = 'paid';
      order.paymentOrderId = razorpay_order_id;
      order.paymentId = razorpay_payment_id;
      await order.save();
      getIO()?.to(`order:${order.id}`).emit('order:updated', { orderId: order.id, paymentStatus: 'paid' });
      res.json({ order });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/orders/:id/chat', requireCustomerAuth, async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.customer!.id }).lean();
    if (!order) return next(Errors.notFound('Order'));
    const tickets = await SupportTicket.find({ orderId: order._id }).sort({ createdAt: 1 }).lean();
    const messages = tickets.flatMap((t) => t.messages || []);
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/orders/:id/chat',
  requireCustomerAuth,
  validate({ body: z.object({ text: z.string().trim().min(1).max(500) }) }),
  async (req, res, next) => {
    try {
      const order = await Order.findOne({ _id: req.params.id, customerId: req.customer!.id });
      if (!order) return next(Errors.notFound('Order'));

      let ticket = await SupportTicket.findOne({ orderId: order._id });
      if (!ticket) {
        ticket = await SupportTicket.create({
          ticketNumber: `TKT-${Date.now().toString().slice(-6)}`,
          customerId: req.customer!.id,
          customerName: req.customer!.name,
          customerPhone: req.customer!.phone,
          orderId: order._id,
          orderNumber: order.orderNumber,
          category: 'other',
          priority: 'medium',
          channel: 'chat',
          status: 'open',
          slaDueAt: new Date(Date.now() + 5 * 60 * 1000),
          messages: [],
        });
      }
      const msg = { sender: req.customer!.name, text: req.body.text, at: new Date() };
      ticket.messages.push(msg);
      await ticket.save();

      getIO()?.to(`order:${order.id}`).emit('order:chat', msg);
      getIO()?.to('admin').emit('order:chat', { orderId: order.id, ticketId: ticket.id, ...msg });
      res.status(201).json({ message: msg });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/notify-me', async (req, res) => {
  res.json({ subscribed: true, message: "We'll notify you as soon as this is available!" });
});

router.post(
  '/privacy/consent',
  requireCustomerAuth,
  validate({ body: z.object({ purpose: z.string().min(2).max(100), granted: z.boolean() }) }),
  async (req, res, next) => {
    try {
      const record = await ConsentRecord.create({
        subjectId: req.customer!.id,
        subjectType: 'customer',
        purpose: req.body.purpose,
        granted: req.body.granted,
        ip: req.ip,
      });
      res.status(201).json({ consent: record });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/privacy/export', requireCustomerAuth, async (req, res, next) => {
  try {
    const [customer, orders, consents] = await Promise.all([
      Customer.findById(req.customer!.id).select('-pendingOtp').lean(),
      Order.find({ customerId: req.customer!.id }).select('orderNumber bill status createdAt').lean(),
      ConsentRecord.find({ subjectId: req.customer!.id, subjectType: 'customer' }).lean(),
    ]);
    res.json({ exportedAt: new Date().toISOString(), customer, orders, consents });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id/invoice', requireCustomerAuth, async (req, res, next) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, customerId: req.customer!.id })
      .populate('storeId', 'name address city franchiseId')
      .lean();
    if (!order) return next(Errors.notFound('Order'));

    const storeObj = order.storeId as unknown as {
      name?: string;
      address?: string;
      city?: string;
      franchiseId?: string;
    };
    const franchise = storeObj?.franchiseId
      ? await Franchise.findById(storeObj.franchiseId).select('businessName gstNumber fssaiNumber').lean()
      : null;

    res.json({
      invoice: {
        invoiceNumber: `INV-${order.orderNumber}`,
        issuedAt: order.createdAt,
        sellerName: franchise?.businessName || storeObj?.name || 'FirstStore Partner',
        sellerGstin: franchise?.gstNumber || 'UNREGISTERED',
        sellerFssai: franchise?.fssaiNumber || 'PENDING',
        buyerName: order.customerName,
        items: order.items.map((i) => ({
          name: i.name,
          packSize: i.packSize,
          qty: i.qty,
          unitPrice: i.unitPrice,
          gstPercent: i.gstPercent,
          lineTotal: i.unitPrice * i.qty,
        })),
        bill: order.bill,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:id/reviews', async (req, res, next) => {
  try {
    const items = await ProductReview.find({ productId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    const avgRating =
      items.length > 0 ? Number((items.reduce((s, r) => s + r.rating, 0) / items.length).toFixed(1)) : 0;
    res.json({ avgRating, count: items.length, items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/products/:id/reviews',
  requireCustomerAuth,
  validate({
    body: z.object({
      rating: z.number().int().min(1).max(5),
      comment: z.string().trim().max(500).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const prod = await Product.findById(req.params.id).lean();
      if (!prod) return next(Errors.notFound('Product'));
      const review = await ProductReview.findOneAndUpdate(
        { productId: prod._id, customerId: req.customer!.id },
        {
          $set: {
            customerName: req.customer!.name,
            rating: req.body.rating,
            comment: req.body.comment,
          },
        },
        { upsert: true, new: true }
      );
      res.status(201).json({ review });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/delivery-slots', (_req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  res.json({
    slots: [
      { id: 'express', label: '10-15 mins (Express)', date: today, window: 'express' },
      { id: 'slot-1', label: 'Today 5:00 PM - 6:00 PM', date: today, window: '17:00-18:00' },
      { id: 'slot-2', label: 'Today 7:00 PM - 8:00 PM', date: today, window: '19:00-20:00' },
    ],
  });
});

router.get('/buy-again', requireCustomerAuth, async (req, res, next) => {
  try {
    const orders = await Order.find({ customerId: req.customer!.id, status: 'delivered' })
      .sort({ createdAt: -1 })
      .limit(10)
      .select('items.productId')
      .lean();
    const ids = Array.from(new Set(orders.flatMap((o) => o.items.map((i) => i.productId.toString()))));
    const items = await Product.find({ _id: { $in: ids.slice(0, 12) }, status: 'active' }).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.get('/recommendations', async (_req, res, next) => {
  try {
    const items = await Product.find({ status: 'active' }).limit(10).lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/referral/apply',
  requireCustomerAuth,
  validate({ body: z.object({ code: z.string().trim().min(4).max(20) }) }),
  async (req, res, next) => {
    try {
      const me = await Customer.findById(req.customer!.id);
      if (!me) return next(Errors.notFound('Customer'));
      if (me.referredBy) return next(Errors.conflict('Referral code already applied'));

      const referrer = await Customer.findOne({ referralCode: req.body.code.toUpperCase() });
      if (!referrer || referrer.id === me.id) {
        return next(Errors.badRequest('Invalid referral code'));
      }

      me.referredBy = referrer.referralCode;
      me.walletBalance += 50;
      me.walletHistory.push({
        amount: 50,
        type: 'credit',
        reason: `Referral bonus (${referrer.referralCode})`,
        actor: 'system',
        at: new Date(),
      });
      await me.save();

      referrer.walletBalance += 50;
      referrer.walletHistory.push({
        amount: 50,
        type: 'credit',
        reason: `Referred ${me.name}`,
        actor: 'system',
        at: new Date(),
      });
      await referrer.save();

      res.json({ walletBalance: me.walletBalance, bonus: 50 });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/membership/subscribe', requireCustomerAuth, async (req, res, next) => {
  try {
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    const customer = await Customer.findByIdAndUpdate(
      req.customer!.id,
      { $set: { membership: { plan: 'plus', expiresAt } } },
      { new: true }
    ).select('membership');
    res.json({ membership: customer?.membership });
  } catch (err) {
    next(err);
  }
});

const feedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test' && process.env.FORCE_RATE_LIMIT !== '1',
});

router.post(
  '/feedback',
  feedbackLimiter,
  validate({
    body: z.object({
      rating: z.number().int().min(1).max(5),
      category: z.enum(['delivery', 'products', 'pricing', 'app', 'other']).default('other'),
      message: z.string().trim().min(5).max(500),
      website: z.string().optional(), // honeypot
    }),
  }),
  async (req, res, next) => {
    try {
      if (req.body.website && req.body.website.trim().length > 0) {
        return next(Errors.badRequest('Submission rejected by spam filter'));
      }
      const fb = await CustomerFeedback.create({
        rating: req.body.rating,
        category: req.body.category,
        message: req.body.message,
        source: 'web',
      });
      res.status(201).json({ feedback: { id: fb.id, rating: fb.rating, category: fb.category } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
