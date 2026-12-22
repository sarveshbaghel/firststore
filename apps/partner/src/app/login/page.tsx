'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Phone, ShieldCheck } from 'lucide-react';
import { partnerFetch } from '../../lib/api';
import { PartnerStaff, usePartner } from '../../lib/partner-context';
import { sendFirebasePhoneOtp } from '../../lib/firebase';
import type { ConfirmationResult } from 'firebase/auth';

export default function PartnerLoginPage() {
  const router = useRouter();
  const { loginWithToken } = usePartner();

  const [mode, setMode] = useState<'pin' | 'otp'>('pin');
  const [phone, setPhone] = useState('9600000001');
  const [pin, setPin] = useState('1234');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState('');
  const [fbConfirm, setFbConfirm] = useState<ConfirmationResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      try {
        const confirmation = await sendFirebasePhoneOtp(phone.trim(), 'partner-recaptcha');
        setFbConfirm(confirmation);
        setOtpSent(true);
        setDevOtpHint('Sent via Firebase SMS');
        return;
      } catch {
        // Fallback to backend OTP if Firebase Phone Auth is not enabled for this domain/number
      }
      const res = await partnerFetch<{ sent: boolean; devOtp?: string }>('/v1/partner/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ phone: phone.trim() }),
      });
      setFbConfirm(null);
      setOtpSent(true);
      if (res.devOtp) setDevOtpHint(res.devOtp);
    } catch (err: any) {
      setError(err?.message || 'Failed to send OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'otp' && fbConfirm) {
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
      const payload =
        mode === 'pin'
          ? { phone: phone.trim(), pin: pin.trim() }
          : { phone: phone.trim(), otp: otp.trim() };

      const res = await partnerFetch<{ accessToken: string; staff: PartnerStaff }>(
        '/v1/partner/auth/login',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      loginWithToken(res.accessToken, res.staff);
      router.replace('/');
    } catch (err: any) {
      setError(err?.message || 'Invalid credentials');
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
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={mode === 'otp' && !otpSent ? handleSendOtp : handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label className="block text-sm font-semibold text-text-primary">Registered Mobile</label>
            <div className="relative">
              <Phone className="h-4 w-4 text-text-secondary absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit mobile number"
                className="w-full min-h-[44px] pl-10 pr-3 rounded-xl border border-border bg-surface text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>
          </div>

          {mode === 'pin' ? (
            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-text-primary">4-Digit Staff PIN</label>
              <input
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
              <div className="flex items-center justify-between">
                <label className="block text-sm font-semibold text-text-primary">Enter 6-Digit OTP</label>
                <button
                  type="button"
                  onClick={() => setOtpSent(false)}
                  className="text-xs font-semibold text-primary underline"
                >
                  Change number
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-border bg-surface text-base sm:text-sm tracking-[0.3em] font-bold focus:outline-none focus:ring-2 focus:ring-primary"
              />
              {devOtpHint && (
                <p className="text-xs text-primary font-medium">Dev OTP: {devOtpHint}</p>
              )}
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
        <div className="rounded-xl bg-background border border-border p-3 text-xs text-text-secondary space-y-1">
          <p className="font-semibold text-text-primary">Demo Store Accounts (PIN: 1234 / OTP: 123456)</p>
          <p>Owner: 9600000001 • Manager: 9600000002 • Picker: 9600000003</p>
        </div>
      </div>
    </div>
  );
}
