import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
  ConfirmationResult,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBetS9Yz5u5ghHnR_2gklyiZizxWTtA5v0',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || 'firststore-f2a00.firebaseapp.com',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'firststore-f2a00',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || 'firststore-f2a00.firebasestorage.app',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '158969906169',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '1:158969906169:web:59be3709e6dbccfbc5f328',
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || 'G-E3MP9PYGKM',
};

export const firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = typeof window !== 'undefined' ? getAuth(firebaseApp) : null;

if (typeof window !== 'undefined') {
  isSupported()
    .then((ok) => {
      if (ok) getAnalytics(firebaseApp);
    })
    .catch(() => {});
}

const verifierCache = new Map<string, RecaptchaVerifier>();

export function getOrCreateRecaptcha(containerId: string): RecaptchaVerifier {
  if (!firebaseAuth) throw new Error('Firebase Auth unavailable on server');
  const existing = verifierCache.get(containerId);
  if (existing) return existing;
  const verifier = new RecaptchaVerifier(firebaseAuth, containerId, { size: 'invisible' });
  verifierCache.set(containerId, verifier);
  return verifier;
}

export async function sendFirebasePhoneOtp(
  phone10: string,
  containerId: string
): Promise<ConfirmationResult> {
  if (!firebaseAuth) throw new Error('Firebase Auth unavailable on server');
  const verifier = getOrCreateRecaptcha(containerId);
  return signInWithPhoneNumber(firebaseAuth, `+91${phone10}`, verifier);
}

export async function signOutFirebase(): Promise<void> {
  if (firebaseAuth) {
    await signOut(firebaseAuth).catch(() => {});
  }
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-verification-code':
      return 'Incorrect OTP. Please check the 6-digit code and try again.';
    case 'auth/code-expired':
      return 'OTP has expired. Please request a new code.';
    case 'auth/too-many-requests':
      return 'Too many OTP attempts. Please wait a few minutes and try again.';
    case 'auth/captcha-check-failed':
      return 'reCAPTCHA verification failed. Please refresh and try again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase. Check your connection.';
    case 'auth/invalid-phone-number':
      return 'Enter a valid 10-digit Indian mobile number.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}
