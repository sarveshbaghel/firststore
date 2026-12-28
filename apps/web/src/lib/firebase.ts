import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  type Auth, RecaptchaVerifier, signInWithPhoneNumber, type ConfirmationResult,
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

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

export function getFirebaseApp(): FirebaseApp {
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  }
  return cachedApp;
}

export function getFirebaseAuth(): Auth {
  if (!cachedAuth) {
    cachedAuth = getAuth(getFirebaseApp());
  }
  return cachedAuth;
}

export async function signInWithGoogleFirebase(): Promise<{ idToken: string; email: string | null; displayName: string | null }> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  const idToken = await cred.user.getIdToken(true);
  return {
    idToken,
    email: cred.user.email,
    displayName: cred.user.displayName,
  };
}

export async function signInWithEmailFirebase(email: string, password: string): Promise<string> {
  const auth = getFirebaseAuth();
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user.getIdToken(true);
}

export async function signUpWithEmailFirebase(
  email: string,
  password: string,
): Promise<{ idToken: string | null; emailVerified: boolean }> {
  const auth = getFirebaseAuth();
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (!cred.user.emailVerified) {
    await sendEmailVerification(cred.user);
    return { idToken: null, emailVerified: false };
  }
  return { idToken: await cred.user.getIdToken(true), emailVerified: true };
}

export async function refreshVerifiedIdToken(): Promise<{ idToken: string | null; emailVerified: boolean }> {
  const user = getFirebaseAuth().currentUser;
  if (!user) return { idToken: null, emailVerified: false };
  await user.reload();
  if (!user.emailVerified) return { idToken: null, emailVerified: false };
  return { idToken: await user.getIdToken(true), emailVerified: true };
}

export async function sendPasswordResetFirebase(email: string): Promise<void> {
  await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
}

export async function signOutFirebase(): Promise<void> {
  try {
    await signOut(getFirebaseAuth());
  } catch {
    // Ignore if Firebase wasn't initialized yet
  }
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please check and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in popup was closed before completing.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups and try again.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Firebase. Check your internet connection.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    default:
      return (err as Error)?.message || 'Authentication failed. Please try again.';
  }
}

export async function sendFirebasePhoneOtp(
  phone10: string,
  containerId: string
): Promise<ConfirmationResult> {
  const firebaseAuth = getFirebaseAuth();
  if (!firebaseAuth) throw new Error('Firebase Auth unavailable on server');
  const verifier = new RecaptchaVerifier(firebaseAuth, containerId, { size: 'invisible' });
  return signInWithPhoneNumber(firebaseAuth, `+91${phone10}`, verifier);
}
