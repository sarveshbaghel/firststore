import { accessHeader } from '../utils/cookies';
import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AdminModule, AdminRole, canWriteModule, hasModuleAccess } from '@firststore/shared';
import { env } from '../config/env';
import { Errors } from '../utils/errors';
import { recordAudit } from '../utils/audit';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  assignedRegions: string[];
}

export interface AuthCustomer {
  id: string;
  phone: string;
  name: string;
  type: 'customer';
}

export interface AuthPartner {
  id: string;
  phone: string;
  name: string;
  role: 'owner' | 'store_manager' | 'picker';
  franchiseId: string;
  storeIds: string[];
  type: 'partner';
}

export interface AuthRider {
  id: string;
  phone: string;
  name: string;
  riderCode: string;
  type: 'rider';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      customer?: AuthCustomer;
      partner?: AuthPartner;
      rider?: AuthRider;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = accessHeader(req, 'admin');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(Errors.unauthorized('Missing or invalid authorization header'));
  }

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthUser & { type?: string };
    if ('purpose' in payload || payload.type === 'customer' || payload.type === 'partner' || payload.type === 'rider') {
      return next(Errors.forbidden('Admin credentials required'));
    }
    req.user = payload;
    next();
  } catch {
    next(Errors.unauthorized('Session expired or invalid token'));
  }
}

export function requirePartnerAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = accessHeader(req, 'partner');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(Errors.unauthorized('Please log in to continue'));
  }

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthPartner;
    if (payload.type !== 'partner') {
      return next(Errors.unauthorized('Partner session required'));
    }
    req.partner = payload;
    next();
  } catch {
    next(Errors.unauthorized('Session expired. Please log in again'));
  }
}

export function requireRiderAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = accessHeader(req, 'rider');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(Errors.unauthorized('Please log in to continue'));
  }

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthRider;
    if (payload.type !== 'rider') {
      return next(Errors.forbidden('Rider session required'));
    }
    req.rider = payload;
    next();
  } catch {
    next(Errors.unauthorized('Session expired. Please log in again'));
  }
}

export function requireCustomerAuth(req: Request, _res: Response, next: NextFunction): void {
  const authHeader = accessHeader(req, 'customer');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(Errors.unauthorized('Please log in to continue'));
  }

  const token = authHeader.slice(7);
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AuthCustomer;
    if (payload.type !== 'customer') {
      return next(Errors.unauthorized('Customer session required'));
    }
    req.customer = payload;
    next();
  } catch {
    next(Errors.unauthorized('Session expired. Please log in again'));
  }
}

export function requireModule(module: AdminModule, requireWrite = false) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const user = req.user;
    if (!user) {
      return next(Errors.unauthorized());
    }

    const allowed = requireWrite
      ? canWriteModule(user.role, module)
      : hasModuleAccess(user.role, module);

    if (!allowed) {
      await recordAudit({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        event: 'forbidden_access_attempt',
        objectType: module,
        after: { method: req.method, path: req.originalUrl },
        req,
      });
      return next(Errors.forbidden());
    }

    next();
  };
}
