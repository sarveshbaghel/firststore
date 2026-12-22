import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAnalytics, isSupported } from 'firebase/analytics';
import {
  getAuth,
  GoogleAuthProvider,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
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

export async function signInWithGoogleFirebase(): Promise<string> {
  if (!firebaseAuth) throw new Error('Firebase Auth unavailable on server');
  const provider = new GoogleAuthProvider();
  const cred = await signInWithPopup(firebaseAuth, provider);
  return cred.user.getIdToken();
}

export async function sendFirebasePhoneOtp(
  phone10: string,
  containerId: string
): Promise<ConfirmationResult> {
  if (!firebaseAuth) throw new Error('Firebase Auth unavailable on server');
  const verifier = new RecaptchaVerifier(firebaseAuth, containerId, { size: 'invisible' });
  return signInWithPhoneNumber(firebaseAuth, `+91${phone10}`, verifier);
}
