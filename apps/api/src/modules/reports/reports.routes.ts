import { Router } from 'express';
import { requireAuth, requireModule } from '../../middleware/auth';
import { Order } from '../../models/Order';
import { Store } from '../../models/Store';
import { InventoryItem } from '../../models/InventoryItem';
import { Customer } from '../../models/Customer';
import { Rider } from '../../models/Rider';
import { Settlement } from '../../models/Settlement';
import { Coupon } from '../../models/Promotion';
import { StaffUser } from '../../models/StaffUser';
import { CustomerFeedback } from '../../models/CustomerFeedback';

const router = Router();

/**
 * GET /v1/reports/summary?type=sales|store_scorecard|delivery|inventory|customer|promotions|finance
 * Implements all 7 report definitions from PRD 11.15 & 16.11.
 */
router.get('/summary', requireAuth, requireModule('reports'), async (req, res, next) => {
  try {
    const type = typeof req.query.type === 'string' ? req.query.type : 'sales';
    const city = typeof req.query.city === 'string' ? req.query.city : undefined;

    if (type === 'sales') {
      const match: Record<string, unknown> = {
        status: { $nin: ['cancelled_by_customer', 'cancelled_by_store', 'cancelled_by_admin'] },
      };
      if (city) match['deliveryAddress.city'] = city;

      const rows = await Order.aggregate([
        { $match: match },
        {
          $group: {
            _id: '$deliveryAddress.city',
            orders: { $sum: 1 },
            gmv: { $sum: '$bill.grandTotal' },
            discounts: { $sum: '$bill.discount' },
          },
        },
        { $project: { city: '$_id', orders: 1, gmv: 1, discounts: 1, _id: 0 } },
      ]);
      return res.json({ type, generatedAt: new Date().toISOString(), rows });
    }

    if (type === 'store_scorecard') {
      const stores = await Store.find(city ? { city } : {}).lean();
      const rows = await Promise.all(
        stores.map(async (s) => {
          const total = await Order.countDocuments({ storeId: s._id });
          const delivered = await Order.countDocuments({ storeId: s._id, status: 'delivered' });
          const cancelled = await Order.countDocuments({
            storeId: s._id,
            status: { $in: ['cancelled_by_store', 'cancelled_by_admin'] },
          });
          return {
            storeCode: s.code,
            storeName: s.name,
            city: s.city,
            orders: total,
            fillRatePct: total > 0 ? Math.round((delivered / total) * 100) : 100,
            cancellationPct: total > 0 ? Math.round((cancelled / total) * 100) : 0,
            rating: s.rating,
          };
        })
      );
      return res.json({ type, generatedAt: new Date().toISOString(), rows });
    }

    if (type === 'delivery') {
      const riders = await Rider.find(city ? { city } : {}).lean();
      const rows = riders.map((r) => ({
        riderCode: r.riderCode,
        name: r.name,
        city: r.city,
        deliveries: r.deliveriesCount,
        acceptanceRate: `${r.acceptanceRate}%`,
        rating: r.rating,
        strikes: r.strikes,
      }));
      return res.json({ type, generatedAt: new Date().toISOString(), rows });
    }

    if (type === 'inventory') {
      const inv = await InventoryItem.find()
        .populate('storeId', 'name code city')
        .populate('productId', 'sku name sellingPrice')
        .limit(100)
        .lean();
      const rows = inv.map((i) => {
        const store = i.storeId as unknown as { name?: string; city?: string } | null;
        const prod = i.productId as unknown as { sku?: string; name?: string; sellingPrice?: number } | null;
        return {
          store: store?.name ?? '—',
          city: store?.city ?? '—',
          sku: prod?.sku ?? '—',
          product: prod?.name ?? '—',
          onHand: i.onHand,
          reserved: i.reserved,
          available: i.onHand - i.reserved,
          stockValue: Math.round((i.onHand - i.reserved) * (prod?.sellingPrice ?? 0)),
        };
      });
      return res.json({ type, generatedAt: new Date().toISOString(), rows });
    }

    if (type === 'customer') {
      const customers = await Customer.aggregate([
        { $group: { _id: '$city', count: { $sum: 1 }, totalWallet: { $sum: '$walletBalance' } } },
        { $project: { city: '$_id', customers: '$count', totalWallet: 1, _id: 0 } },
      ]);
      return res.json({ type, generatedAt: new Date().toISOString(), rows: customers });
    }

    if (type === 'promotions') {
      const coupons = await Coupon.find().lean();
      const rows = coupons.map((c) => ({
        code: c.code,
        type: c.type,
        value: c.value,
        usedCount: c.usedCount,
        limit: c.usageLimitTotal,
        isActive: c.isActive,
      }));
      return res.json({ type, generatedAt: new Date().toISOString(), rows });
    }

    // finance
    const settlements = await Settlement.find()
      .populate('franchiseId', 'franchiseCode businessName')
      .lean();
    const rows = settlements.map((s) => {
      const fr = s.franchiseId as unknown as { franchiseCode?: string; businessName?: string } | null;
      return {
        batchNumber: s.batchNumber,
        franchise: fr?.businessName ?? '—',
        grossSales: s.grossSales,
        platformFee: s.platformFee,
        refunds: s.refunds,
        netPayable: s.netPayable,
        status: s.status,
      };
    });

    if (type === 'acquisition') {
      const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const dateFmt = (d: Date) =>
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);

      const [custs, riders, partners] = await Promise.all([
        Customer.find({ createdAt: { $gte: since } }).select('createdAt firebaseUid').lean(),
        Rider.find({ createdAt: { $gte: since } }).select('createdAt firebaseUid').lean(),
        StaffUser.find({ createdAt: { $gte: since } }).select('createdAt firebaseUid').lean(),
      ]);

      const map = new Map<string, { date: string; role: string; source: string; count: number }>();
      const add = (dt: Date, role: string, hasFirebase: boolean) => {
        const date = dateFmt(dt);
        const source = hasFirebase ? 'firebase' : 'otp_or_pin';
        const key = `${date}|${role}|${source}`;
        const existing = map.get(key) || { date, role, source, count: 0 };
        existing.count += 1;
        map.set(key, existing);
      };

      for (const c of custs) add(c.createdAt, 'customer', Boolean((c as { firebaseUid?: string }).firebaseUid));
      for (const r of riders) add(r.createdAt, 'rider', Boolean((r as { firebaseUid?: string }).firebaseUid));
      for (const p of partners) add(p.createdAt, 'partner', Boolean((p as { firebaseUid?: string }).firebaseUid));

      const acqRows = Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
      return res.json({ type, generatedAt: new Date().toISOString(), rows: acqRows });
    }

    if (type === 'feedback') {
      const fbItems = await CustomerFeedback.find().sort({ createdAt: -1 }).limit(100).lean();
      const fbRows = fbItems.map((f) => ({
        date: new Date(f.createdAt).toISOString().slice(0, 10),
        rating: f.rating,
        category: f.category,
        message: f.message,
        source: f.source,
      }));
      return res.json({ type, generatedAt: new Date().toISOString(), rows: fbRows });
    }

    return res.json({ type, generatedAt: new Date().toISOString(), rows });
  } catch (err) {
    next(err);
  }
});

export default router;
