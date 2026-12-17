import { Router } from 'express';
import { AuditLog } from '../../models/AuditLog';
import { requireAuth, requireModule } from '../../middleware/auth';

const router = Router();

/**
 * GET /v1/audit-logs
 * Immutable audit log viewer (PRD 11.16 & 16.12).
 */
router.get('/', requireAuth, requireModule('settings'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (typeof req.query.event === 'string' && req.query.event) filter.event = req.query.event;
    if (typeof req.query.objectType === 'string' && req.query.objectType) {
      filter.objectType = req.query.objectType;
    }

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));

    const [items, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.json({ items, total, page, limit });
  } catch (err) {
    next(err);
  }
});

export default router;
