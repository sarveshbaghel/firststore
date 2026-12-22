'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bike, Phone, ShieldCheck } from 'lucide-react';
import { riderFetch } from '../../lib/api';
import { useRider } from '../../lib/rider-context';
import { sendFirebasePhoneOtp } from '../../lib/firebase';
import type { ConfirmationResult } from 'firebase/auth';

export default function RiderLoginPage() {
  const router = useRouter();
  const { loginWithToken, unlockAudio } = useRider();

  const [phone, setPhone] = useState('9700000001');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [devOtpHint, setDevOtpHint] = useState('');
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
    unlockAudio();
    setError('');
    setBusy(true);
    try {
      try {
        const confirmation = await sendFirebasePhoneOtp(phone.trim(), 'rider-recaptcha');
        setFbConfirm(confirmation);
        setOtpSent(true);
        setResendIn(30);
        setDevOtpHint('Sent via Firebase SMS');
        return;
      } catch {
        // Fallback to backend OTP if Firebase Phone Auth is not enabled for this domain/number
      }
      const res = await riderFetch<{ sent: boolean; devOtp?: string }>('/v1/rider/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim() }),
      });
      setFbConfirm(null);
      setOtpSent(true);
      setResendIn(30);
      if (res.devOtp) setDevOtpHint(res.devOtp);
    } catch (err: any) {
      setError(err?.message || 'Unable to send OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAudio();
    setError('');
    setBusy(true);
    try {
      if (fbConfirm) {
        const cred = await fbConfirm.confirm(otp.trim());
        const idToken = await cred.user.getIdToken();
        const res = await riderFetch<{ accessToken: string; rider: { status: string } }>(
          '/v1/rider/auth/firebase',
          { method: 'POST', body: JSON.stringify({ idToken }) }
        );
        await loginWithToken(res.accessToken);
        if (res.rider.status === 'pending_kyc' || res.rider.status === 'rejected') {
          router.replace('/onboarding');
        } else {
          router.replace('/');
        }
        return;
      }
      const res = await riderFetch<{ accessToken: string; rider: { status: string } }>(
        '/v1/rider/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ phone: phone.trim(), otp: otp.trim() }),
        }
      );
      await loginWithToken(res.accessToken);
      if (res.rider.status === 'pending_kyc' || res.rider.status === 'rejected') {
        router.replace('/onboarding');
      } else {
        router.replace('/');
      }
    } catch (err: any) {
      setError(err?.message || 'Invalid OTP');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-surface rounded-2xl border border-border shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-xl bg-primary text-white flex items-center justify-center">
            <Bike className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-text-primary">FirstStore Rider</h1>
            <p className="text-xs text-text-secondary">10–15 Min Delivery Partner App</p>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={otpSent ? handleLogin : handleSendOtp} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="rider-phone" className="block text-sm font-semibold text-text-primary">
              Registered Mobile Number
            </label>
            <div className="relative">
              <Phone className="h-4 w-4 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="rider-phone"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit mobile number"
                className="w-full min-h-[48px] pl-10 pr-3 rounded-xl border border-border bg-surface text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          {otpSent && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="rider-otp" className="block text-sm font-semibold text-text-primary">
                  6-Digit OTP
                </label>
                <button
                  type="button"
                  disabled={resendIn > 0}
                  onClick={() => handleSendOtp()}
                  className="text-xs font-bold text-primary disabled:text-text-secondary"
                >
                  {resendIn > 0 ? `Resend in ${resendIn}s` : 'Resend OTP'}
                </button>
              </div>
              <div className="relative">
                <ShieldCheck className="h-4 w-4 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="rider-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  placeholder="123456"
                  className="w-full min-h-[48px] pl-10 pr-3 rounded-xl border border-border bg-surface text-base tracking-[0.3em] font-bold focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              {devOtpHint && (
                <p className="text-xs text-primary font-semibold">Dev OTP: {devOtpHint}</p>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm transition disabled:opacity-60"
          >
            {busy ? 'Please wait...' : otpSent ? 'Verify & Sign In' : 'Send OTP'}
          </button>
        </form>

        <div id="rider-recaptcha" />
        {process.env.NODE_ENV !== 'production' && (
          <div className="rounded-xl bg-background border border-border p-3 text-xs text-text-secondary space-y-1">
            <p className="font-semibold text-text-primary">Seeded Dev Riders (OTP: 123456)</p>
            <p>Online-ready: 9700000001–9700000006 • Blocked: 9700000009</p>
          </div>
        )}
      </div>
    </div>
  );
}
