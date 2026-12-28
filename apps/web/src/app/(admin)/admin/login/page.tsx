'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/admin/api';
import { useAuth, AdminUserProfile } from '@/lib/admin/auth-context';
import { signInWithGoogleFirebase } from '@/lib/firebase';

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useAuth();

  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        requiresTwoStep: boolean;
        challengeToken: string;
        devOtp?: string;
      }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setChallengeToken(res.challengeToken);
      setDevOtpHint(res.devOtp ?? null);
      setStep('otp');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        accessToken: string;
        user: AdminUserProfile;
      }>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ challengeToken, otp }),
      });
      setSession(res.user);
      router.replace('/admin');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'OTP verification failed');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFirebaseGoogleLogin() {
    setError(null);
    setSubmitting(true);
    try {
      const idToken = (await signInWithGoogleFirebase()).idToken;
      const res = await apiFetch<{
        requiresTwoStep: boolean;
        challengeToken: string;
        devOtp?: string;
      }>('/auth/firebase', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      setChallengeToken(res.challengeToken);
      setDevOtpHint(res.devOtp ?? null);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Firebase Google sign-in failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center bg-espresso-900 p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-6 sm:p-8 border border-espresso-200">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-espresso-600 flex items-center justify-center text-white font-bold text-lg">
            FS
          </div>
          <div>
            <h1 className="text-xl font-bold text-espresso-900">FirstStore Admin</h1>
            <p className="text-xs text-espresso-500">Head-Office Operations Portal</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700">
            {error}
          </div>
        )}

        {step === 'credentials' ? (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-espresso-900 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@firststore.in"
                className="w-full min-h-[44px] px-3 py-2 border border-espresso-200 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-espresso-600"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-espresso-900 mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 pr-12 border border-espresso-200 rounded-lg text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-espresso-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] flex items-center justify-center text-espresso-500 hover:text-espresso-900"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={!email || !password || submitting}
              className="w-full min-h-[44px] py-2.5 rounded-lg bg-espresso-600 hover:bg-espresso-700 disabled:bg-espresso-200 text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Lock className="w-4 h-4" />
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleFirebaseGoogleLogin}
              className="w-full min-h-[44px] py-2.5 rounded-lg border border-espresso-200 hover:bg-espresso-50 text-espresso-900 font-medium text-sm transition-colors"
            >
              Sign in with Google (Firebase)
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="p-3 rounded-lg bg-espresso-50 border border-espresso-200 text-xs text-espresso-700">
              Enter the 6-digit verification code sent to your registered phone.
              {devOtpHint && (
                <div className="mt-1 font-mono font-semibold text-espresso-600">
                  Dev OTP: {devOtpHint}
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-espresso-900 mb-1">
                6-digit verification code
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full px-3 py-2 border border-espresso-200 rounded-lg text-center font-mono text-lg tracking-widest focus:outline-none focus:ring-2 focus:ring-espresso-600"
              />
            </div>

            <button
              type="submit"
              disabled={otp.length !== 6 || submitting}
              className="w-full py-2.5 rounded-lg bg-espresso-600 hover:bg-espresso-700 disabled:bg-espresso-200 text-white font-medium text-sm flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              {submitting ? 'Verifying...' : 'Verify & Continue'}
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('credentials');
                setOtp('');
                setError(null);
              }}
              className="w-full text-xs text-espresso-500 hover:text-espresso-900"
            >
              Back to email & password
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
