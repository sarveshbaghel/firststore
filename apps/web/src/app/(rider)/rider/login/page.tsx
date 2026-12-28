'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Headphones,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import { ApiError, riderFetch } from '@/lib/rider/api';
import { useRider } from '@/lib/rider/rider-context';
import {
  mapFirebaseAuthError,
  refreshVerifiedIdToken,
  signInWithEmailFirebase,
  signInWithGoogleFirebase,
  signUpWithEmailFirebase,
} from '@/lib/firebase';

function FirstStoreMark({ size = 'md' }: { size?: 'md' | 'lg' }) {
  const iconCls = size === 'lg' ? 'h-8 w-8' : 'h-7 w-7';
  const textCls = size === 'lg' ? 'text-2xl' : 'text-xl';
  return (
    <span className="inline-flex items-center gap-2 select-none">
      <svg
        viewBox="0 0 32 32"
        className={`${iconCls} text-[#1F7A4D] shrink-0`}
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M15.6 26.2C9.2 25.4 4.8 20.1 4.8 13.4c0-3.2 1.1-6.2 3.1-8.5 3.6 1.5 6.4 4.5 7.7 8.4V26.2Z" />
        <path
          d="M17.4 26.2V15.3c1.2-3.6 3.9-6.4 7.4-7.9 1.6 2.1 2.4 4.7 2.4 7.4 0 5.9-4.1 10.6-9.8 11.4Z"
          opacity="0.82"
        />
      </svg>
      <span className={`${textCls} font-extrabold tracking-tight text-[#165B39]`}>FirstStore</span>
    </span>
  );
}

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

export default function RiderLoginPage() {
  const router = useRouter();
  const { refreshMe, unlockAudio } = useRider();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Register fields (auto-filled from Google account when available)
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [vehicleType, setVehicleType] = useState<'bike' | 'scooter' | 'bicycle' | 'ev'>('bike');
  const [consent, setConsent] = useState(true);
  const [googleIdToken, setGoogleIdToken] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const completeFirebaseExchange = async (idToken: string) => {
    const res = await riderFetch<{
      accessToken: string;
      rider: { status: string; statusReason?: string };
    }>('/v1/rider/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    await refreshMe();
    unlockAudio();
    if (res.rider.status === 'pending_kyc') {
      router.replace('/rider/onboarding');
    } else if (res.rider.status === 'under_review' || res.rider.status === 'rejected') {
      router.replace(
        `/rider/status?state=${res.rider.status}&reason=${encodeURIComponent(res.rider.statusReason || '')}`,
      );
    } else {
      router.replace('/rider');
    }
  };

  const completeSignup = async (idToken: string) => {
    const cleanPhone = phone.replace(/\D/g, '');
    const res = await riderFetch<{ accessToken: string }>('/v1/rider/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        idToken,
        name: name.trim(),
        phone: cleanPhone,
        city: city.trim(),
        vehicleType,
        consentGiven: true,
      }),
    });
    await refreshMe();
    unlockAudio();
    router.replace('/rider/onboarding');
  };

  const validateRegisterFields = (requirePassword: boolean): string | null => {
    if (name.trim().length < 2) return 'Enter your full name.';
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) return 'Enter a valid 10-digit mobile number.';
    if (city.trim().length < 2) return 'Enter your city.';
    if (!consent) return 'Please accept the rider terms and privacy policy.';
    if (requirePassword) {
      if (!email.trim()) return 'Enter your email address.';
      if (password.length < 6) return 'Password must be at least 6 characters.';
    }
    return null;
  };

  const handleGoogleAction = async () => {
    setError('');
    setInfoMsg('');
    setBusy(true);
    try {
      const googleUser = await signInWithGoogleFirebase();
      // Always fetch and pre-fill name & email from Google account
      if (googleUser.displayName && !name.trim()) setName(googleUser.displayName);
      if (googleUser.email) setEmail(googleUser.email);

      if (mode === 'login') {
        try {
          await completeFirebaseExchange(googleUser.idToken);
        } catch (err) {
          if (err instanceof ApiError && err.code === 'NOT_REGISTERED') {
            // Switch right to register mode with Google info pre-filled
            setGoogleIdToken(googleUser.idToken);
            setMode('register');
            setInfoMsg(
              `Signed in as ${googleUser.displayName || googleUser.email}. Enter your mobile number and city to complete registration.`
            );
            return;
          }
          throw err;
        }
      } else {
        setGoogleIdToken(googleUser.idToken);
        const validationErr = validateRegisterFields(false);
        if (validationErr) {
          setInfoMsg(
            `Google account connected (${googleUser.displayName || googleUser.email}). ${validationErr}`
          );
          return;
        }
        await completeSignup(googleUser.idToken);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(mapFirebaseAuthError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');

    if (mode === 'login') {
      if (!email.trim() || !password) {
        setError('Enter your email and password.');
        return;
      }
      setBusy(true);
      try {
        const idToken = await signInWithEmailFirebase(email, password);
        await completeFirebaseExchange(idToken);
      } catch (err) {
        if (err instanceof ApiError && err.code === 'NOT_REGISTERED') {
          setMode('register');
          setInfoMsg('No rider account found for this email. Complete registration below.');
        } else {
          setError(err instanceof ApiError ? err.message : mapFirebaseAuthError(err));
        }
      } finally {
        setBusy(false);
      }
      return;
    }

    // Register mode
    const validationErr = validateRegisterFields(!googleIdToken);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setBusy(true);
    try {
      let idToken = googleIdToken;
      if (!idToken) {
        const refreshed = await refreshVerifiedIdToken();
        if (refreshed.emailVerified && refreshed.idToken) {
          idToken = refreshed.idToken;
        } else {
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
            setInfoMsg('Verification email sent. Please verify your email in your inbox, then click Register again.');
            return;
          }
          idToken = created.idToken;
        }
      }
      await completeSignup(idToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError('');
    setInfoMsg('');
    if (next === 'login') setGoogleIdToken(null);
  };

  return (
    <div
      className="relative min-h-dvh overflow-hidden flex items-center py-8 px-4 sm:px-8 lg:px-12"
      style={{
        background:
          'linear-gradient(135deg, #EDF6EF 0%, #DFF0E3 50%, #C6E3CC 100%)',
      }}
    >
      {/* Subtle bottom-left organic green wave */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1440 220"
        className="pointer-events-none absolute bottom-0 left-0 w-full h-36 sm:h-48 text-[#85C69A]/30"
        preserveAspectRatio="none"
      >
        <path
          fill="currentColor"
          d="M0,96 C240,180 480,20 760,110 C1040,200 1260,100 1440,60 L1440,220 L0,220 Z"
        />
      </svg>

      <div className="relative z-10 mx-auto w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        {/* Left Hero Column */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <FirstStoreMark size="lg" />
          </div>

          <div className="space-y-3 max-w-xl">
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#132A1C] leading-[1.08]">
              Join as a
              <br />
              FirstStore Rider
            </h1>
            <p className="text-base sm:text-lg text-[#3B5244] font-medium">
              Deliver freshness. Earn better.
            </p>
          </div>

          <div>
            <button
              type="button"
              onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
              className="inline-flex items-center gap-2 rounded-full bg-[#1F7A4D] hover:bg-[#165B39] px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors"
            >
              <span>{mode === 'login' ? 'Become a Rider' : 'Back to Rider Login'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* 3 Feature Pillars Card */}
          <div className="rounded-2xl bg-white/85 backdrop-blur border border-white/80 shadow-sm px-4 py-4 sm:px-6 sm:py-5 grid grid-cols-3 divide-x divide-[#E5EFE7] max-w-xl">
            <div className="flex flex-col items-center text-center px-2">
              <Wallet className="h-6 w-6 text-[#1F7A4D] mb-2" />
              <span className="text-xs sm:text-sm font-semibold text-[#1F2937] leading-snug">
                Attractive Earnings
              </span>
            </div>
            <div className="flex flex-col items-center text-center px-2">
              <ShieldCheck className="h-6 w-6 text-[#1F7A4D] mb-2" />
              <span className="text-xs sm:text-sm font-semibold text-[#1F2937] leading-snug">
                Safe &amp; Secure Deliveries
              </span>
            </div>
            <div className="flex flex-col items-center text-center px-2">
              <Headphones className="h-6 w-6 text-[#1F7A4D] mb-2" />
              <span className="text-xs sm:text-sm font-semibold text-[#1F2937] leading-snug">
                Dedicated Support
              </span>
            </div>
          </div>
        </div>

        {/* Right Login / Register Card */}
        <div className="lg:col-span-5">
          <div className="relative overflow-hidden rounded-3xl bg-white border border-[#E5EFE7] shadow-xl">
            <div className="p-6 sm:p-8 pb-20 sm:pb-24">
              <div className="text-center mb-5">
                <div className="flex justify-center mb-3">
                  <FirstStoreMark size="md" />
                </div>
                <h2 className="text-2xl font-extrabold text-[#132A1C]">
                  {mode === 'login' ? 'Rider Login' : 'Rider Registration'}
                </h2>
                <p className="text-xs sm:text-sm text-[#6B7280] mt-1">
                  {mode === 'login'
                    ? 'Welcome back! Please login to continue'
                    : 'Create your rider account to start delivering'}
                </p>
              </div>

              {infoMsg && (
                <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs sm:text-sm font-medium text-emerald-800">
                  {infoMsg}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleFormSubmit} className="space-y-3">
                {mode === 'register' && (
                  <>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B7280]" />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Full Name"
                        aria-label="Full Name"
                        className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={phone}
                          onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="Mobile (10 digits)"
                          aria-label="Mobile Number"
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-9 pr-2.5 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
                        />
                      </div>

                      <div className="relative">
                        <MapPin className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6B7280]" />
                        <input
                          type="text"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="City"
                          aria-label="City"
                          className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-9 pr-2.5 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
                        />
                      </div>
                    </div>

                    <select
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as any)}
                      aria-label="Vehicle Type"
                      className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
                    >
                      <option value="bike">Motorcycle / Bike</option>
                      <option value="scooter">Scooter</option>
                      <option value="ev">Electric Two-Wheeler</option>
                      <option value="bicycle">Bicycle</option>
                    </select>
                  </>
                )}

                {!googleIdToken && (
                  <>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B7280]" />
                      <input
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="Email Address"
                        aria-label="Email Address"
                        className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
                      />
                    </div>

                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B7280]" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        aria-label="Password"
                        className="min-h-[44px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-10 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-3 text-[#6B7280] hover:text-[#1F2937] p-0.5"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </>
                )}

                {mode === 'register' && (
                  <label className="flex items-start gap-2 text-xs text-[#4B5563] cursor-pointer pt-0.5">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-[#D1D5DB] text-[#1F7A4D] focus:ring-[#1F7A4D]"
                    />
                    <span>I accept the FirstStore Rider terms &amp; privacy policy.</span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#1F7A4D] hover:bg-[#165A38] px-4 py-3 text-sm font-bold text-white transition-colors disabled:opacity-60"
                >
                  <span>
                    {busy
                      ? 'Please wait...'
                      : mode === 'login'
                      ? 'Login'
                      : 'Complete Registration'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>

              {!googleIdToken && (
                <>
                  <div className="relative flex items-center py-3.5">
                    <div className="flex-grow border-t border-[#E5E0D8]" />
                    <span className="mx-3 shrink-0 text-xs font-medium text-[#6B7280]">or</span>
                    <div className="flex-grow border-t border-[#E5E0D8]" />
                  </div>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleGoogleAction}
                    className="min-h-[46px] w-full flex items-center justify-center gap-3 rounded-full border border-[#D1D5DB] bg-white px-4 py-2.5 text-sm font-semibold text-[#1F2937] hover:bg-[#FAF7F4] transition-colors disabled:opacity-60"
                  >
                    <GoogleLogo />
                    <span>{busy ? 'Signing in...' : 'Continue with Google'}</span>
                  </button>
                </>
              )}

              <div className="mt-4 text-center text-xs text-[#4B5563]">
                {mode === 'login' ? (
                  <>
                    New to FirstStore?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className="font-semibold text-[#1F7A4D] hover:underline"
                    >
                      Register as a Rider
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className="font-semibold text-[#1F7A4D] hover:underline"
                    >
                      Login
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Subtle city + wave footer graphic inside card */}
            <svg
              aria-hidden="true"
              viewBox="0 0 400 72"
              className="pointer-events-none absolute bottom-0 left-0 w-full h-16 text-[#1F7A4D]/12"
              preserveAspectRatio="none"
            >
              <path
                fill="currentColor"
                d="M0 72V44h18v-14h22v14h14V26h24v18h16V34h20v10h28V20h26v24h18V32h22v12h30V28h24v16h20V36h22v8h34V22h28v22h18V38h18v34H0Z"
              />
              <path
                fill="#1F7A4D"
                fillOpacity="0.22"
                d="M0 72 C90 54 180 62 270 52 C330 46 370 54 400 50 L400 72 Z"
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
