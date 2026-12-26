'use client';

import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { API_BASE, CustomerProfile, useCustomer } from '@/lib/customer-context';
import { trackSignUp } from '@/lib/analytics';
import { signInWithGoogleFirebase } from '@/lib/firebase';

export function OtpLoginModal({
  open,
  onClose,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const { setAuth } = useCustomer();
  const [step, setStep] = useState<'phone' | 'otp' | 'profile'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const id = setTimeout(() => setResendIn((r) => r - 1), 1000);
    return () => clearTimeout(id);
  }, [resendIn]);

  if (!open) return null;

  const isPhoneValid = /^[6-9]\d{9}$/.test(phone);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!isPhoneValid) {
      setError('Enter a valid 10-digit mobile number');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/customer/auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to send OTP');
      setDevOtp(data.devOtp || null);
      setResendIn(30);
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/customer/auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, otp }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Invalid OTP');

      setAuth(data.accessToken, data.customer as CustomerProfile);
      if (data.isNewUser) {
        trackSignUp('otp');
        setStep('profile');
      } else {
        onSuccess?.();
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleFirebase() {
    setError(null);
    setLoading(true);
    try {
      const idToken = await signInWithGoogleFirebase();
      const res = await fetch(`${API_BASE}/customer/auth/firebase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Firebase login failed');
      setAuth(data.accessToken, data.customer as CustomerProfile);
      if (data.isNewUser) {
        trackSignUp('google');
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Firebase login failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const token = localStorage.getItem('fs_customer_token');
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/customer/profile`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name, email }),
      });
      const data = await res.json();
      if (res.ok && data.customer) {
        setAuth(token, { ...data.customer, id: data.customer._id || data.customer.id });
      }
      onSuccess?.();
      onClose();
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-xl max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-brand-900">
            {step === 'phone'
              ? 'Login or Sign up'
              : step === 'otp'
                ? 'Verify OTP'
                : 'Complete your profile'}
          </h2>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-brand-100"
            aria-label="Close login modal"
          >
            <X className="w-5 h-5 text-brand-600" />
          </button>
        </div>

        {error && (
          <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        {step === 'phone' && (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-brand-700 mb-1">
                Mobile Number
              </label>
              <div className="flex items-center border border-brand-200 rounded-xl overflow-hidden">
                <span className="px-3 py-2.5 bg-brand-50 text-sm font-semibold text-brand-700 border-r border-brand-200">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 10-digit mobile number"
                  className="flex-1 px-3 py-2.5 text-base sm:text-sm focus:outline-none min-h-[44px]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={!isPhoneValid || loading}
              className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:bg-brand-200 text-white font-semibold text-sm"
            >
              {loading ? 'Sending OTP...' : 'Continue'}
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleFirebase}
              className="w-full min-h-[44px] py-2.5 rounded-xl border border-brand-200 hover:bg-brand-50 text-brand-900 font-semibold text-sm"
            >
              Continue with Google (Firebase)
            </button>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <p className="text-xs text-brand-600">
              Sent 6-digit code to +91 {phone}{' '}
              <button
                type="button"
                onClick={() => setStep('phone')}
                className="text-brand-600 underline font-medium"
              >
                Edit number
              </button>
            </p>
            {devOtp && (
              <div className="p-2.5 rounded-xl bg-brand-50 border border-brand-200 text-xs font-mono text-brand-700">
                Dev OTP: <strong>{devOtp}</strong>
              </div>
            )}
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
              placeholder="6-digit OTP"
              className="w-full px-3 py-3 border border-brand-200 rounded-xl text-center font-mono text-lg tracking-widest"
            />
            <button
              type="submit"
              disabled={otp.length !== 6 || loading}
              className="w-full py-3 rounded-xl bg-brand-600 disabled:bg-brand-200 text-white font-semibold text-sm"
            >
              {loading ? 'Verifying...' : 'Verify'}
            </button>
            <div className="text-center text-xs text-brand-500">
              {resendIn > 0 ? (
                <span>Resend OTP in {resendIn}s</span>
              ) : (
                <button type="button" onClick={handleSendOtp} className="text-brand-600 font-semibold">
                  Resend OTP
                </button>
              )}
            </div>
          </form>
        )}

        {step === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <input
              required
              minLength={2}
              maxLength={50}
              placeholder="Your full name *"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2.5 border border-brand-200 rounded-xl text-sm"
            />
            <input
              type="email"
              placeholder="Email (optional)"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2.5 border border-brand-200 rounded-xl text-sm"
            />
            <button
              type="submit"
              disabled={name.trim().length < 2 || loading}
              className="w-full py-3 rounded-xl bg-brand-600 text-white font-semibold text-sm"
            >
              Save & Continue
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
