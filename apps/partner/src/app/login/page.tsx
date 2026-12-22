'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { KeyRound, Phone, ShieldCheck } from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import { ApiError, partnerFetch } from '../../lib/api';
import { PartnerStaff, usePartner } from '../../lib/partner-context';
import { mapFirebaseAuthError, sendFirebasePhoneOtp } from '../../lib/firebase';

export default function PartnerLoginPage() {
  const router = useRouter();
  const { loginWithToken } = usePartner();

  const [mode, setMode] = useState<'otp' | 'pin'>('otp');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [fbConfirm, setFbConfirm] = useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  const handleSendOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const confirmation = await sendFirebasePhoneOtp(phone.trim(), 'partner-recaptcha');
      setFbConfirm(confirmation);
      setOtpSent(true);
      setResendIn(30);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'otp') {
        if (!fbConfirm) {
          setError('Please request an OTP first.');
          return;
        }
        const cred = await fbConfirm.confirm(otp.trim());
        const idToken = await cred.user.getIdToken();
        const res = await partnerFetch<{ accessToken: string; staff: PartnerStaff }>(
          '/v1/partner/auth/firebase',
          { method: 'POST', body: JSON.stringify({ idToken }) }
        );
        loginWithToken(res.accessToken, res.staff);
        router.replace('/');
        return;
      }

      const res = await partnerFetch<{ accessToken: string; staff: PartnerStaff }>(
        '/v1/partner/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ phone: phone.trim(), pin: pin.trim() }),
        }
      );
      loginWithToken(res.accessToken, res.staff);
      router.replace('/');
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'ACCOUNT_PENDING' || err.code === 'ACCOUNT_REJECTED')) {
        const state = err.code === 'ACCOUNT_PENDING' ? 'pending' : 'rejected';
        router.replace(`/status?state=${state}&reason=${encodeURIComponent(err.message)}`);
        return;
      }
      setError(err instanceof ApiError ? err.message : mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-surface rounded-2xl border border-border shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-xl bg-primary text-white font-bold text-lg flex items-center justify-center">
            FS
          </div>
          <div>
            <h1 className="text-xl font-bold text-text-primary">FirstStore Partner</h1>
            <p className="text-xs text-text-secondary">Franchise Store & Picker Portal</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-background border border-border">
          <button
            type="button"
            onClick={() => {
              setMode('otp');
              setError('');
            }}
            className={`min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
              mode === 'otp' ? 'bg-primary text-white' : 'text-text-secondary'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            <span>Phone OTP</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('pin');
              setError('');
            }}
            className={`min-h-[44px] rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition ${
              mode === 'pin' ? 'bg-primary text-white' : 'text-text-secondary'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            <span>4-Digit PIN</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={mode === 'otp' && !otpSent ? handleSendOtp : handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="partner-phone" className="block text-sm font-semibold text-text-primary">
              Registered Mobile
            </label>
            <div className="relative">
              <Phone className="h-4 w-4 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="partner-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                disabled={mode === 'otp' && otpSent}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit mobile number"
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-border bg-surface text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary disabled:bg-background"
              />
            </div>
          </div>

          {mode === 'pin' ? (
            <div className="space-y-1.5">
              <label htmlFor="partner-pin" className="block text-sm font-semibold text-text-primary">
                4-Digit Staff PIN
              </label>
              <input
                id="partner-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-border bg-surface text-base sm:text-sm tracking-[0.4em] font-bold focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          ) : otpSent ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtp('');
                    setFbConfirm(null);
                  }}
                  className="font-semibold text-primary underline"
                >
                  Change number
                </button>
                <button
                  type="button"
                  disabled={resendIn > 0 || busy}
                  onClick={() => handleSendOtp()}
                  className="font-semibold text-primary disabled:text-text-secondary"
                >
                  {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit OTP"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-border bg-surface text-base sm:text-sm tracking-[0.3em] font-bold focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          ) : null}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm transition disabled:opacity-60"
          >
            {busy
              ? 'Please wait...'
              : mode === 'otp' && !otpSent
              ? 'Send OTP'
              : 'Sign In to Store'}
          </button>
        </form>

        <div id="partner-recaptcha" />

        <div className="text-center text-xs text-text-secondary pt-2 border-t border-border">
          Want to open a FirstStore franchise?{' '}
          <Link href="/signup" className="font-bold text-primary underline">
            Apply / Sign Up
          </Link>
        </div>
      </div>
    </div>
  );
}
