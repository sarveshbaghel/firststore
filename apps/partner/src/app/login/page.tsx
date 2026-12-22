'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound, Lock, Mail, Phone } from 'lucide-react';
import { ApiError, partnerFetch } from '../../lib/api';
import { PartnerStaff, usePartner } from '../../lib/partner-context';
import {
  mapFirebaseAuthError,
  signInWithEmailFirebase,
  signInWithGoogleFirebase,
} from '../../lib/firebase';

function GoogleLogo() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function PartnerLoginPage() {
  const router = useRouter();
  const { loginWithToken } = usePartner();

  const [mode, setMode] = useState<'firebase' | 'pin'>('firebase');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const completeFirebaseExchange = async (idToken: string) => {
    const res = await partnerFetch<{
      accessToken: string;
      staff: PartnerStaff;
    }>('/v1/partner/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    loginWithToken(res.accessToken, res.staff);
    router.replace('/');
  };

  const handleApiError = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.code === 'ACCOUNT_PENDING') {
        router.replace('/status?state=pending');
        return;
      }
      if (err.code === 'ACCOUNT_REJECTED') {
        router.replace(`/status?state=rejected&reason=${encodeURIComponent(err.message)}`);
        return;
      }
      if (err.code === 'NOT_REGISTERED') {
        setError('No partner account found for this login. Please apply on the Sign up page first.');
        return;
      }
      setError(err.message);
    } else {
      setError(mapFirebaseAuthError(err));
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setBusy(true);
    try {
      const { idToken } = await signInWithGoogleFirebase();
      await completeFirebaseExchange(idToken);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    try {
      const idToken = await signInWithEmailFirebase(email, password);
      await completeFirebaseExchange(idToken);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(false);
    }
  };

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter your 4-digit staff PIN.');
      return;
    }
    setBusy(true);
    try {
      const res = await partnerFetch<{
        accessToken: string;
        staff: PartnerStaff;
      }>('/v1/partner/auth/login', {
        method: 'POST',
        body: JSON.stringify({ phone: cleanPhone, pin }),
      });
      loginWithToken(res.accessToken, res.staff);
      router.replace('/');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to sign in');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#FAF7F4] px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1F7A4D] text-lg font-extrabold text-white">
            FS
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#1F2937]">FirstStore Partner</h1>
            <p className="text-xs text-[#6B7280]">Franchise Store &amp; Picker Portal</p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl bg-[#FAF7F4] p-1 border border-[#E5E0D8]">
          <button
            type="button"
            onClick={() => {
              setMode('firebase');
              setError('');
            }}
            className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === 'firebase' ? 'bg-[#1F7A4D] text-white' : 'text-[#4B5563]'
            }`}
          >
            <Mail className="h-4 w-4" />
            Email / Google
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pin');
              setError('');
            }}
            className={`min-h-[44px] flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition-colors ${
              mode === 'pin' ? 'bg-[#1F7A4D] text-white' : 'text-[#4B5563]'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            4-Digit PIN
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {mode === 'firebase' ? (
          <div className="space-y-4">
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="min-h-[48px] w-full flex items-center justify-center gap-3 rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-sm font-semibold text-[#1F2937] hover:bg-[#FAF7F4] disabled:opacity-60"
            >
              <GoogleLogo />
              <span>{busy ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#E5E0D8]" />
              <span className="mx-3 shrink-0 text-xs font-medium uppercase tracking-wide text-[#6B7280]">
                or with email
              </span>
              <div className="flex-grow border-t border-[#E5E0D8]" />
            </div>

            <form onSubmit={handleEmailLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@store.in"
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-base text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-base text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="min-h-[48px] w-full rounded-xl bg-[#1F7A4D] px-4 py-3 text-sm font-bold text-white hover:bg-[#165A38] disabled:opacity-60"
              >
                {busy ? 'Signing in...' : 'Sign In with Email'}
              </button>
            </form>
          </div>
        ) : (
          <form onSubmit={handlePinLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">
                Registered Mobile
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9600000001"
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-base text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">
                4-Digit Staff PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-4 py-2.5 text-base tracking-[0.5em] text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="min-h-[48px] w-full rounded-xl bg-[#1F7A4D] px-4 py-3 text-sm font-bold text-white hover:bg-[#165A38] disabled:opacity-60"
            >
              {busy ? 'Signing in...' : 'Sign In with PIN'}
            </button>
          </form>
        )}

        <div className="mt-5 text-center text-sm text-[#4B5563]">
          New store partner?{' '}
          <Link href="/signup" className="font-semibold text-[#1F7A4D] hover:underline">
            Apply for a store account
          </Link>
        </div>

        <div className="mt-4 rounded-xl bg-[#FAF7F4] p-3 text-xs text-[#4B5563] border border-[#E5E0D8]">
          <p className="font-semibold text-[#1F2937] mb-1">Demo Store PIN Accounts (PIN: 1234)</p>
          <p>Owner: 9600000001 • Manager: 9600000002 • Picker: 9600000003</p>
        </div>
      </div>
    </div>
  );
}
