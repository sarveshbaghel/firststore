import { randomBytes, timingSafeEqual } from 'crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { readCookie, secure, csrfName } from '../utils/cookies';

export const csrf: RequestHandler = (req, res, next) => {
  const cookie = readCookie(req.headers.cookie, csrfName);
  if (!cookie) res.cookie(csrfName, randomBytes(32).toString('hex'), { secure, sameSite: 'lax', path: '/' });
  const role = /^\/(customer|partner|rider)(?:\/|$)/i.exec(req.path)?.[1]?.toLowerCase() ?? 'admin';
  const get = (kind: string) => readCookie(req.headers.cookie, 'fs_' + role + '_' + kind);
  const refresh = get('refresh');
  if (refresh) res.set('X-Session-Refresh', 'available');
  if (get('access') || refresh) res.set('Cache-Control', 'private, no-store');
  if (/^(GET|HEAD|OPTIONS)$/.test(req.method) || req.headers.authorization?.startsWith('Bearer ')) return next();
  if (get('access') || refresh) {
    let origin = req.get('Origin');
    if (!origin && req.get('Referer')) {
      try { origin = new URL(req.get('Referer')!).origin; } catch { /* reject */ }
    }
    const token = Buffer.from(req.get('X-CSRF-Token') || '');
    if (origin !== env.APP_ORIGIN || !cookie || token.length !== Buffer.byteLength(cookie) ||
        !timingSafeEqual(token, Buffer.from(cookie))) {
      res.status(403).json({code: 'CSRF', message: 'Invalid request origin or CSRF token'});
      return;
    }
    if (refresh && /\/auth\/(refresh|logout)\/?$/i.test(req.path) && !req.body?.refreshToken) {
      req.body = { ...req.body, refreshToken: refresh };
    }
  }
  next();
};
