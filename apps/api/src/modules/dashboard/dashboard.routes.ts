import { Router } from 'express';
import { requireAuth, requireModule } from '../../middleware/auth';
import { Order } from '../../models/Order';
import { Store } from '../../models/Store';
import { Franchise } from '../../models/Franchise';

const router = Router();

/**
 * GET /v1/dashboard/summary
 * Live KPIs, order board counts, and operational alerts (PRD 11.4 & 16.3).
 */
router.get('/summary', requireAuth, requireModule('dashboard'), async (req, res, next) => {
  try {
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;
    const storeFilter: Record<string, unknown> = {};
    if (city) storeFilter.city = city;
    if (req.user?.role === 'franchise_manager' && req.user.assignedRegions.length > 0) {
      storeFilter.region = { $in: req.user.assignedRegions };
    }

    const stores = await Store.find(storeFilter).select('_id status lastHeartbeatAt name city').lean();
    const storeIds = stores.map((s) => s._id);

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const orderMatch: Record<string, unknown> = {
      createdAt: { $gte: startOfDay },
      ...(storeIds.length > 0 || city || req.user?.role === 'franchise_manager'
        ? { storeId: { $in: storeIds } }
        : {}),
    };

    const [ordersToday, statusAgg, gmvAgg, stuckOrders, franchiseCount] = await Promise.all([
      Order.countDocuments({ ...orderMatch, status: { $ne: 'cancelled_by_customer' } }),
      Order.aggregate([
        { $match: orderMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Order.aggregate([
        {
          $match: {
            ...orderMatch,
            status: { $nin: ['cancelled_by_customer', 'cancelled_by_store', 'cancelled_by_admin'] },
          },
        },
        { $group: { _id: null, gmv: { $sum: '$bill.grandTotal' }, count: { $sum: 1 } } },
      ]),
      Order.countDocuments({
        status: 'placed',
        createdAt: { $lt: new Date(Date.now() - 60 * 1000) },
      }),
      Franchise.countDocuments({ status: 'active' }),
    ]);

    const statusCounts: Record<string, number> = {};
    for (const row of statusAgg) {
      statusCounts[row._id] = row.count;
    }

    const gmv = gmvAgg[0]?.gmv ?? 0;
    const deliveredCount = statusCounts.delivered ?? 0;
    const aov = deliveredCount > 0 ? Math.round(gmv / deliveredCount) : 0;

    const twoMinsAgo = new Date(Date.now() - 2 * 60 * 1000);
    const activeStores = stores.filter(
      (s) => s.status === 'open' && (!s.lastHeartbeatAt || s.lastHeartbeatAt >= twoMinsAgo)
    ).length;

    const offlineStores = stores.filter(
      (s) => s.status === 'open' && s.lastHeartbeatAt && s.lastHeartbeatAt < twoMinsAgo
    );

    res.json({
      kpis: {
        ordersToday,
        gmv,
        aov,
        activeStores,
        totalStores: stores.length,
        activeFranchises: franchiseCount,
        deliveredToday: deliveredCount,
      },
      liveOrderBoard: {
        placed: statusCounts.placed ?? 0,
        packing: (statusCounts.accepted_by_store ?? 0) + (statusCounts.packing ?? 0),
        packed: statusCounts.packed ?? 0,
        withRider:
          (statusCounts.rider_assigned ?? 0) +
          (statusCounts.picked_up ?? 0) +
          (statusCounts.out_for_delivery ?? 0),
        delivered: deliveredCount,
        cancelled:
          (statusCounts.cancelled_by_customer ?? 0) +
          (statusCounts.cancelled_by_store ?? 0) +
          (statusCounts.cancelled_by_admin ?? 0),
      },
      alerts: {
        stuckOrders,
        offlineStores: offlineStores.map((s) => ({ id: s._id, name: s.name, city: s.city })),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
