import { Router } from 'express';
import { z } from 'zod';
import {
  ALLOWED_FRANCHISE_TRANSITIONS,
  canTransition,
  emailSchema,
  gstSchema,
  ifscSchema,
  mandatoryReasonSchema,
  panSchema,
  phoneSchema,
} from '@firststore/shared';
import { Franchise } from '../../models/Franchise';
import { Store } from '../../models/Store';
import { StaffUser } from '../../models/StaffUser';
import { requireAuth, requireModule } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { Errors } from '../../utils/errors';
import { escapeRegex } from '../../utils/sanitize';
import { recordAudit } from '../../utils/audit';

const router = Router();

const createFranchiseSchema = z.object({
  ownerName: z.string().trim().min(2).max(80),
  phone: phoneSchema,
  email: emailSchema,
  businessName: z.string().trim().min(2).max(120),
  businessType: z.enum(['proprietorship', 'partnership', 'company']),
  city: z.string().trim().min(2),
  region: z.string().trim().min(2),
  pan: panSchema,
  gstNumber: gstSchema.optional().or(z.literal('')),
  fssaiNumber: z.string().trim().optional(),
  bankAccount: z.string().trim().optional(),
  bankIfsc: ifscSchema.optional().or(z.literal('')),
  bankHolder: z.string().trim().optional(),
  securityDeposit: z.number().min(0).default(0),
  franchiseFee: z.number().min(0).default(0),
  revenueSharePercent: z.number().min(0).max(100).default(18),
  platformFeeAmount: z.number().min(0).default(15),
});

const statusChangeSchema = z.object({
  status: z.enum([
    'application_submitted',
    'kyc_in_review',
    'kyc_rejected',
    'agreement_pending',
    'active',
    'suspended',
    'terminated',
  ]),
  reason: mandatoryReasonSchema.optional(),
});

router.get('/', requireAuth, requireModule('franchises'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.status === 'string' && req.query.status) {
      filter.status = req.query.status;
    }
    if (typeof req.query.city === 'string' && req.query.city) {
      filter.city = req.query.city;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const q = escapeRegex(req.query.search.trim());
      filter.$or = [
        { ownerName: new RegExp(q, 'i') },
        { businessName: new RegExp(q, 'i') },
        { franchiseCode: new RegExp(q, 'i') },
        { phone: new RegExp(q, 'i') },
      ];
    }
    if (req.user?.role === 'franchise_manager' && req.user.assignedRegions.length > 0) {
      filter.region = { $in: req.user.assignedRegions };
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const [items, total] = await Promise.all([
      Franchise.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Franchise.countDocuments(filter),
    ]);

    res.json({ items, total, page, limit });
  } catch (err) {
    next(err);
  }
});

router.get('/partner-applications', requireAuth, requireModule('franchises'), async (_req, res, next) => {
  try {
    const items = await StaffUser.find({ status: { $in: ['pending', 'rejected'] } })
      .select('-pinHash -pendingOtp')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/partner-applications/:id',
  requireAuth,
  requireModule('franchises', true),
  validate({
    body: z.object({
      action: z.enum(['approve', 'reject']),
      reason: z.string().trim().min(3).max(300).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const appUser = await StaffUser.findById(req.params.id);
      if (!appUser) return next(Errors.notFound('PartnerApplication'));

      if (req.body.action === 'reject') {
        appUser.status = 'rejected';
        appUser.isActive = false;
        appUser.statusReason = req.body.reason || 'Application did not meet requirements';
        await appUser.save();
        res.json({ application: appUser });
        return;
      }

      // Approve: create/link Franchise & Store if not yet assigned
      if (!appUser.franchiseId) {
        const count = await Franchise.countDocuments();
        const city = appUser.applicationDetails?.city || 'Jaipur';
        const franchise = await Franchise.create({
          franchiseCode: `FRN-${100001 + count}`,
          ownerName: appUser.name,
          phone: appUser.phone,
          email: `partner.${appUser.phone}@firststore.in`,
          businessName: appUser.applicationDetails?.businessName || `${appUser.name} Store`,
          businessType: 'proprietorship',
          city,
          region: 'Rajasthan',
          pan: `ABCDE${String(1000 + (count % 8999))}F`,
          status: 'active',
        });
        const store = await Store.create({
          franchiseId: franchise._id,
          name: appUser.applicationDetails?.businessName || `${appUser.name} Store`,
          code: `STR-${1000 + count}`,
          address: appUser.applicationDetails?.address || `${city} Main Road`,
          city,
          region: 'Rajasthan',
          location: { type: 'Point', coordinates: [75.8189, 26.8549] },
          status: 'open',
        });
        appUser.franchiseId = franchise._id as any;
        appUser.storeIds = [store._id as any];
      }

      appUser.status = 'approved';
      appUser.isActive = true;
      appUser.statusReason = undefined;
      await appUser.save();

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'partner_application_approved',
        objectType: 'StaffUser',
        objectId: appUser.id,
        req,
      });

      res.json({ application: appUser });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/:id', requireAuth, requireModule('franchises'), async (req, res, next) => {
  try {
    const franchise = await Franchise.findById(req.params.id).lean();
    if (!franchise) return next(Errors.notFound('Franchise'));

    if (
      req.user?.role === 'franchise_manager' &&
      req.user.assignedRegions.length > 0 &&
      !req.user.assignedRegions.includes(franchise.region)
    ) {
      return next(Errors.forbidden('Franchise is outside your assigned region'));
    }

    const stores = await Store.find({ franchiseId: franchise._id }).lean();
    res.json({ franchise, stores });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAuth,
  requireModule('franchises', true),
  validate({ body: createFranchiseSchema }),
  async (req, res, next) => {
    try {
      const code = `FRN-${Date.now().toString().slice(-6)}`;
      const franchise = await Franchise.create({
        ...req.body,
        gstNumber: req.body.gstNumber || undefined,
        bankIfsc: req.body.bankIfsc || undefined,
        franchiseCode: code,
        status: 'lead',
      });

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'franchise_created',
        objectType: 'Franchise',
        objectId: franchise.id,
        after: { franchiseCode: code, ownerName: franchise.ownerName, city: franchise.city },
        req,
      });

      res.status(201).json({ franchise });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/:id/status',
  requireAuth,
  requireModule('franchises', true),
  validate({ body: statusChangeSchema }),
  async (req, res, next) => {
    try {
      const franchise = await Franchise.findById(req.params.id);
      if (!franchise) return next(Errors.notFound('Franchise'));

      const nextStatus = req.body.status;
      if (!canTransition(ALLOWED_FRANCHISE_TRANSITIONS, franchise.status, nextStatus)) {
        return next(
          Errors.badRequest(`Cannot transition franchise from ${franchise.status} to ${nextStatus}`)
        );
      }

      if (['kyc_rejected', 'suspended', 'terminated'].includes(nextStatus) && !req.body.reason) {
        return next(Errors.badRequest('A reason is required for this status change'));
      }

      const prevStatus = franchise.status;
      franchise.status = nextStatus;
      if (nextStatus === 'kyc_rejected') {
        franchise.kycRejectionReason = req.body.reason;
      }
      if (nextStatus === 'active' && !franchise.onboardedAt) {
        franchise.onboardedAt = new Date();
      }
      await franchise.save();

      // Suspending or terminating a franchise takes all of its stores offline (PRD 11.5 & 16.4)
      if (nextStatus === 'suspended' || nextStatus === 'terminated') {
        await Store.updateMany({ franchiseId: franchise._id }, { $set: { status: 'suspended' } });
      }

      await recordAudit({
        actorId: req.user!.id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        event: 'franchise_status_changed',
        objectType: 'Franchise',
        objectId: franchise.id,
        before: { status: prevStatus },
        after: { status: nextStatus },
        reason: req.body.reason,
        req,
      });

      res.json({ franchise });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
