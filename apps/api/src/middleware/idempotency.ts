import { Request, Response, NextFunction } from 'express';
import { IdempotencyRecord } from '../models/IdempotencyRecord';

/**
 * Idempotency middleware for order creation, payments, and refunds (PRD 15.6).
 */
export async function idempotencyGuard(req: Request, res: Response, next: NextFunction): Promise<void> {
  const key = req.headers['idempotency-key'];
  if (!key || typeof key !== 'string') {
    return next();
  }

  const existing = await IdempotencyRecord.findOne({ key }).lean();
  if (existing) {
    res.status(existing.statusCode).json(existing.responseBody);
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 500) {
      IdempotencyRecord.create({
        key,
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        responseBody: body,
      }).catch((err) => console.error('Idempotency save failed:', err));
    }
    return originalJson(body);
  }) as Response['json'];

  next();
}
