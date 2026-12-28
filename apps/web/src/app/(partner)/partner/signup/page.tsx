'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, Lock, Mail, MapPin, Phone, User } from 'lucide-react';
import { ApiError, partnerFetch } from '@/lib/partner/api';
import { PartnerStaff, usePartner } from '@/lib/partner/partner-context';
import {
  mapFirebaseAuthError,
  refreshVerifiedIdToken,
  signInWithEmailFirebase,
  signInWithGoogleFirebase,
  signUpWithEmailFirebase,
} from '@/lib/firebase';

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

export default function PartnerSignupPage() {
  const router = useRouter();
  const { setStaffSession } = usePartner();

  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const validateCommonFields = (): string | null => {
    if (name.trim().length < 2) return 'Enter your full name.';
    if (businessName.trim().length < 2) return 'Enter your store or franchise name.';
    if (city.trim().length < 2) return 'Enter your city.';
    if (address.trim().length < 5) return 'Enter your store address.';
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) return 'Enter a valid 10-digit mobile number.';
    if (!consent) return 'Please accept the partner terms and privacy policy.';
    return null;
  };

  const submitSignup = async (idToken: string) => {
    const cleanPhone = phone.replace(/\D/g, '');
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
        phone: cleanPhone,
        businessName: businessName.trim(),
        city: city.trim(),
        address: address.trim(),
        consentGiven: true,
      }),
    });

    if (res.activatedInvited && res.accessToken && res.staff) {
      setStaffSession(res.staff);
      router.replace('/partner');
      return;
    }
    router.replace('/partner/status?state=pending');
  };

  const handleGoogleSignup = async () => {
    setError('');
    const validationError = validateCommonFields();
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    try {
      const { idToken } = await signInWithGoogleFirebase();
      await submitSignup(idToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const validationError = validateCommonFields();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const refreshed = await refreshVerifiedIdToken();
      let idToken = refreshed.emailVerified ? refreshed.idToken : null;
      if (!idToken) {
        const created = await signUpWithEmailFirebase(email, password).catch(async (err) => {
          if ((err as { code?: string })?.code === 'auth/email-already-in-use') {
            await signInWithEmailFirebase(email, password);
            const check = await refreshVerifiedIdToken();
            if (check.emailVerified && check.idToken) {
              return { idToken: check.idToken, emailVerified: true };
            }
          }
          throw err;
        });
        if (!created.emailVerified || !created.idToken) {
          setError('Verification email sent. Please verify your email in your inbox, then submit again.');
          return;
        }
        idToken = created.idToken;
      }
      await submitSignup(idToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#FAF7F4] px-4 py-8">
      <div className="w-full max-w-lg rounded-2xl border border-[#E5E0D8] bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#1F7A4D] text-lg font-extrabold text-white">
            FS
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#1F2937]">Partner Store Application</h1>
            <p className="text-xs text-[#6B7280]">
              Apply to run a FirstStore franchise or activate an invited staff account
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleEmailSignup} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">Full Name</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rajesh Sharma"
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-base text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">
                Mobile Number
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  placeholder="9876543210"
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-base text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">
                Store / Franchise Name
              </label>
              <div className="relative">
                <Building2 className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="FirstStore Malviya Nagar"
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-base text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">City</label>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Jaipur"
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-base text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">Store Address</label>
            <textarea
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Shop No. 12, Main Market, Sector 4"
              className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-base text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 text-sm text-[#4B5563] cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-[#D1D5DB] text-[#1F7A4D] focus:ring-[#1F7A4D]"
            />
            <span>
              I agree to FirstStore&apos;s Partner Terms &amp; Privacy Policy and understand store
              access requires admin approval (unless invited by an existing store).
            </span>
          </label>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignup}
            className="min-h-[48px] w-full flex items-center justify-center gap-3 rounded-xl border border-[#D1D5DB] bg-white px-4 py-3 text-sm font-semibold text-[#1F2937] hover:bg-[#FAF7F4] disabled:opacity-60"
          >
            <GoogleLogo />
            <span>{busy ? 'Submitting...' : 'Continue & Sign up with Google'}</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#E5E0D8]" />
            <span className="mx-3 shrink-0 text-xs font-medium uppercase tracking-wide text-[#6B7280]">
              or create with email
            </span>
            <div className="flex-grow border-t border-[#E5E0D8]" />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
              <label className="mb-1.5 block text-sm font-semibold text-[#1F2937]">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                <input
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-base text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20 sm:text-sm"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[48px] w-full rounded-xl bg-[#1F7A4D] px-4 py-3 text-sm font-bold text-white hover:bg-[#165A38] disabled:opacity-60"
          >
            {busy ? 'Submitting application...' : 'Submit Partner Application'}
          </button>
        </form>

        <div className="mt-5 text-center text-sm text-[#4B5563]">
          Already have a partner account?{' '}
          <Link href="/partner/login" className="font-semibold text-[#1F7A4D] hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
