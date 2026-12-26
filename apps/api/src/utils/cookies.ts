import type { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export type Role = 'admin' | 'partner' | 'customer' | 'rider';
export const secure = env.APP_ORIGIN.startsWith('https:');
export const csrfName = secure ? '__Host-fs-csrf' : 'fs-csrf';
export function readCookie(header: string | undefined, name: string) {
  return header?.split(';').map(c => c.trim()).find(c => c.startsWith(name + '='))?.slice(name.length + 1);
}

const options = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' };
export function setRoleAuthCookies(res: Response, role: Role, pair: {accessToken:string; refreshToken:string}) {
  res.set('Cache-Control', 'private, no-store');
  for (const kind of ['access', 'refresh'] as const) {
    const token = pair[kind === 'access' ? 'accessToken' : 'refreshToken'];
    const { exp } = jwt.decode(token) as jwt.JwtPayload;
    res.cookie('fs_' + role + '_' + kind, token, { ...options, expires: new Date(exp! * 1000) });
  }
}

export function clearRoleAuthCookies(res: Response, role: Role) {
  for (const kind of ['access', 'refresh']) res.cookie('fs_' + role + '_' + kind, '', {...options, maxAge: 0});
}

export function accessHeader(req: Request, role: Role) {
  const cookie = readCookie(req.headers.cookie, 'fs_' + role + '_access');
  return req.headers.authorization ?? (cookie ? 'Bearer ' + cookie : undefined);
}
