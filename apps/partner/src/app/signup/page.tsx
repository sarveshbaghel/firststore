'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ConfirmationResult } from 'firebase/auth';
import { ApiError, partnerFetch } from '../../lib/api';
import { PartnerStaff, usePartner } from '../../lib/partner-context';
import { mapFirebaseAuthError, sendFirebasePhoneOtp } from '../../lib/firebase';

export default function PartnerSignupPage() {
  const router = useRouter();
  const { loginWithToken } = usePartner();

  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('Jaipur');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);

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

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!consent) {
      setError('Please accept the partner onboarding terms and privacy consent.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const confirmation = await sendFirebasePhoneOtp(phone.trim(), 'partner-signup-recaptcha');
      setFbConfirm(confirmation);
      setOtpSent(true);
      setResendIn(30);
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fbConfirm) return;
    setError('');
    setBusy(true);
    try {
      const cred = await fbConfirm.confirm(otp.trim());
      const idToken = await cred.user.getIdToken();
      const res = await partnerFetch<{
        activatedInvited?: boolean;
        accessToken?: string;
        staff?: PartnerStaff;
        status?: string;
      }>('/v1/partner/auth/signup', {
        method: 'POST',
        body: JSON.stringify({
          idToken,
          name: name.trim(),
          businessName: businessName.trim(),
          city: city.trim(),
          address: address.trim(),
          consentGiven: true,
        }),
      });

      if (res.activatedInvited && res.accessToken && res.staff) {
        loginWithToken(res.accessToken, res.staff);
        router.replace('/');
        return;
      }

      router.replace('/status?state=pending');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-surface rounded-2xl border border-border shadow-lg p-6 sm:p-8 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-text-primary">Partner Store Signup</h1>
          <p className="text-xs text-text-secondary">
            Apply to open a FirstStore franchise or activate an invited store staff account.
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700 font-medium">
            {error}
          </div>
        )}

        <form onSubmit={otpSent ? handleSubmitSignup : handleSendOtp} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              type="text"
              required
              disabled={otpSent}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your full name"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Store / Business Name</label>
            <input
              type="text"
              required
              disabled={otpSent}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="e.g. Sharma Fresh Mart"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">City</label>
              <input
                type="text"
                required
                disabled={otpSent}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Mobile Number</label>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                disabled={otpSent}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                placeholder="10-digit number"
                className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1">Store Address</label>
            <input
              type="text"
              required
              disabled={otpSent}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Shop no, street, landmark"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>

          {!otpSent && (
            <label className="flex items-start gap-2 text-xs text-text-secondary">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-4 w-4"
              />
              <span>
                I consent to FirstStore verifying my mobile number and reviewing this franchise application.
              </span>
            </label>
          )}

          {otpSent && (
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
                <span className="text-text-secondary">
                  {resendIn > 0 ? `Resend in ${resendIn}s` : 'OTP sent'}
                </span>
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
                className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base tracking-[0.3em] font-bold"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[48px] rounded-xl bg-primary hover:bg-primary-dark text-white font-bold text-sm disabled:opacity-60"
          >
            {busy ? 'Please wait...' : otpSent ? 'Verify OTP & Submit Application' : 'Verify Mobile with OTP'}
          </button>
        </form>

        <div id="partner-signup-recaptcha" />

        <div className="text-center text-xs text-text-secondary pt-2 border-t border-border">
          Already registered?{' '}
          <Link href="/login" className="font-bold text-primary underline">
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
