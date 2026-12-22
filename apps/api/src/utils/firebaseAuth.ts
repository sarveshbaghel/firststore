import { cert, getApps, initializeApp, type App, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { Errors } from './errors';

const CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: Record<string, string> = {};
let certsExpireAt = 0;

function getFirebaseAdminApp(): App | null {
  const apps = getApps();
  if (apps.length > 0) return apps[0]!;
  const saJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (saJson) {
    try {
      const parsed = JSON.parse(saJson) as ServiceAccount;
      return initializeApp({
        credential: cert(parsed),
        projectId: env.FIREBASE_PROJECT_ID,
      });
    } catch {
      return null;
    }
  }
  return null;
}

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (Date.now() < certsExpireAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const res = await fetch(CERT_URL);
  if (!res.ok) {
    throw Errors.unauthorized('Unable to fetch Firebase public keys');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/.exec(cacheControl);
  const maxAgeSecs = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;

  cachedCerts = (await res.json()) as Record<string, string>;
  certsExpireAt = Date.now() + maxAgeSecs * 1000;
  return cachedCerts;
}

export interface VerifiedFirebaseUser {
  uid: string;
  phone?: string;
  email?: string;
  name?: string;
}

export function normalizeIndianPhone(raw?: string): string | undefined {
  if (!raw) return undefined;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 10) return digits;
  return undefined;
}

export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  const fbApp = getFirebaseAdminApp();
  if (fbApp) {
    try {
      const decoded = await getAuth(fbApp).verifyIdToken(idToken, true);
      return {
        uid: decoded.uid,
        phone: normalizeIndianPhone(decoded.phone_number),
        email: decoded.email?.toLowerCase(),
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
      };
    } catch {
      throw Errors.unauthorized('Expired or invalid Firebase ID token');
    }
  }

  const decodedComplete = jwt.decode(idToken, { complete: true }) as {
    header?: { kid?: string; alg?: string };
  } | null;

  const kid = decodedComplete?.header?.kid;
  if (!kid || decodedComplete?.header?.alg !== 'RS256') {
    throw Errors.unauthorized('Invalid Firebase ID token');
  }

  const certs = await getFirebasePublicCerts();
  const cert = certs[kid];
  if (!cert) {
    throw Errors.unauthorized('Unknown Firebase signing key');
  }

  const projectId = env.FIREBASE_PROJECT_ID;
  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(idToken, cert, {
      algorithms: ['RS256'],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
    }) as jwt.JwtPayload;
  } catch {
    throw Errors.unauthorized('Expired or invalid Firebase ID token');
  }

  if (!payload.sub) {
    throw Errors.unauthorized('Firebase token missing subject');
  }

  return {
    uid: payload.sub,
    phone: normalizeIndianPhone(typeof payload.phone_number === 'string' ? payload.phone_number : undefined),
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}
