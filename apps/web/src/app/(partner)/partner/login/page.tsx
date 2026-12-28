'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Bike,
  Building2,
  ChevronDown,
  Eye,
  EyeOff,
  Home,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  ShieldCheck,
  Store,
  User,
  Wallet,
} from 'lucide-react';
import { ApiError, partnerFetch } from '@/lib/partner/api';
import { PartnerStaff, usePartner } from '@/lib/partner/partner-context';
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

const OPPORTUNITIES = [
  {
    title: 'Partner Store (Franchise)',
    desc: 'Own and operate a local dark store fulfilling 10–15 minute neighborhood orders.',
    icon: Store,
  },
  {
    title: 'Rent Your Property',
    desc: 'Turn commercial or ground-floor retail space into a high-throughput micro-warehouse.',
    icon: Home,
  },
  {
    title: 'Inventory & Catalogue',
    desc: 'Manage live stock levels, FIFO batches, and store pricing from one dashboard.',
    icon: PackageCheck,
  },
  {
    title: 'Dedicated Delivery Fleet',
    desc: 'Seamless handover codes connect your packed orders directly with FirstStore Riders.',
    icon: Bike,
  },
];

const STEPS = [
  {
    num: '01',
    title: 'Apply & Verify',
    desc: 'Submit your store details and complete digital KYC in minutes.',
  },
  {
    num: '02',
    title: 'Store Setup',
    desc: 'Configure shelves, catalogue SKUs, and assign picker & manager staff.',
  },
  {
    num: '03',
    title: 'Go Live',
    desc: 'Switch your store Open and start receiving real-time neighborhood orders.',
  },
  {
    num: '04',
    title: 'Pack & Settle',
    desc: 'Pack against a live timer, hand over via 4-digit code, and track payouts.',
  },
];

const FAQS = [
  {
    q: 'How do I apply to open a FirstStore Partner Store?',
    a: 'Click "Become a Partner" above, sign in with Google or Email, and submit your store name, city, and address. Our operations team reviews applications promptly.',
  },
  {
    q: 'How do store staff log in?',
    a: 'Owners, store managers, and pickers can sign in using Google, Email & Password, or their 4-digit staff PIN.',
  },
  {
    q: 'How are orders handed over to riders?',
    a: 'Once an order is marked Packed, a 4-digit handover code is generated. The rider enters that code at pickup to confirm chain-of-custody.',
  },
];

export default function PartnerLoginPage() {
  const router = useRouter();
  const { setStaffSession } = usePartner();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [loginMethod, setLoginMethod] = useState<'firebase' | 'pin'>('firebase');

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pinPhone, setPinPhone] = useState('');
  const [pin, setPin] = useState('');

  // Register state
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(true);
  const [googleIdToken, setGoogleIdToken] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const completeFirebaseExchange = async (idToken: string) => {
    const res = await partnerFetch<{
      accessToken: string;
      staff: PartnerStaff;
    }>('/v1/partner/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    setStaffSession(res.staff);
    router.replace('/partner');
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

  const validateRegisterFields = (requirePassword: boolean): string | null => {
    if (name.trim().length < 2) return 'Enter your full name.';
    if (businessName.trim().length < 2) return 'Enter your store or franchise name.';
    if (city.trim().length < 2) return 'Enter your city.';
    if (address.trim().length < 5) return 'Enter your store address.';
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) return 'Enter a valid 10-digit mobile number.';
    if (!consent) return 'Please accept the partner terms and privacy policy.';
    if (requirePassword) {
      if (!email.trim()) return 'Enter your email address.';
      if (password.length < 6) return 'Password must be at least 6 characters.';
    }
    return null;
  };

  const handleApiError = (err: unknown) => {
    if (err instanceof ApiError) {
      if (err.code === 'ACCOUNT_PENDING') {
        router.replace('/partner/status?state=pending');
        return;
      }
      if (err.code === 'ACCOUNT_REJECTED') {
        router.replace(`/partner/status?state=rejected&reason=${encodeURIComponent(err.message)}`);
        return;
      }
      setError(err.message);
    } else {
      setError(mapFirebaseAuthError(err));
    }
  };

  const handleGoogleAction = async () => {
    setError('');
    setInfoMsg('');
    setBusy(true);
    try {
      const googleUser = await signInWithGoogleFirebase();
      if (googleUser.displayName && !name.trim()) setName(googleUser.displayName);
      if (googleUser.email) setEmail(googleUser.email);

      if (authMode === 'login') {
        try {
          await completeFirebaseExchange(googleUser.idToken);
        } catch (err) {
          if (err instanceof ApiError && err.code === 'NOT_REGISTERED') {
            setGoogleIdToken(googleUser.idToken);
            setAuthMode('register');
            setInfoMsg(
              `Signed in as ${googleUser.displayName || googleUser.email}. Complete your store details below to apply.`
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
        await submitSignup(googleUser.idToken);
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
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
        setAuthMode('register');
        setInfoMsg('No partner account found for this email. Apply below to register.');
      } else {
        handleApiError(err);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanPhone = pinPhone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter your 4-digit PIN.');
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
      setStaffSession(res.staff);
      router.replace('/partner');
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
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
              const signedInToken = await signInWithEmailFirebase(email, password);
              const check = await refreshVerifiedIdToken();
              if (check.emailVerified && check.idToken) {
                return { idToken: check.idToken, emailVerified: true };
              }
              void signedInToken;
            }
            throw err;
          });
          if (!created.emailVerified || !created.idToken) {
            setInfoMsg('Verification email sent. Please verify your email in your inbox, then click Submit again.');
            return;
          }
          idToken = created.idToken;
        }
      }
      await submitSignup(idToken);
    } catch (err) {
      handleApiError(err);
    } finally {
      setBusy(false);
    }
  };

  const switchAuthMode = (next: 'login' | 'register') => {
    setAuthMode(next);
    setError('');
    setInfoMsg('');
    if (next === 'login') setGoogleIdToken(null);
  };

  return (
    <div className="min-h-dvh bg-[#F6FAF7] text-[#132A1C]">
      {/* Hero Section (matching Rider login aesthetic + Blinkit Partner copy) */}
      <section
        className="relative overflow-hidden py-10 sm:py-14 px-4 sm:px-8 lg:px-12"
        style={{
          background:
            'linear-gradient(135deg, #EDF6EF 0%, #DFF0E3 50%, #C6E3CC 100%)',
        }}
      >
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
            <div className="flex items-center gap-3">
              <FirstStoreMark size="lg" />
              <span className="rounded-full bg-[#1F7A4D]/10 border border-[#1F7A4D]/20 px-3 py-0.5 text-xs font-bold text-[#165B39]">
                Partner Program
              </span>
            </div>

            <div className="space-y-3 max-w-xl">
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#132A1C] leading-[1.08]">
                Shape the future of
                <br />
                quick commerce.
              </h1>
              <p className="text-base sm:text-lg text-[#3B5244] font-medium">
                Run a local FirstStore dark store with live order, inventory &amp; settlement tools.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => switchAuthMode(authMode === 'login' ? 'register' : 'login')}
                className="inline-flex items-center gap-2 rounded-full bg-[#1F7A4D] hover:bg-[#165B39] px-6 py-3 text-sm font-bold text-white shadow-sm transition-colors"
              >
                <span>{authMode === 'login' ? 'Become a Partner' : 'Back to Partner Login'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href="#how-partnering-works"
                className="inline-flex items-center gap-1.5 rounded-full bg-white/80 hover:bg-white border border-[#D1E7D8] px-5 py-3 text-sm font-bold text-[#165B39] transition-colors"
              >
                How it works
              </a>
            </div>

            {/* 3 Feature Pillars Card */}
            <div className="rounded-2xl bg-white/85 backdrop-blur border border-white/80 shadow-sm px-4 py-4 sm:px-6 sm:py-5 grid grid-cols-3 divide-x divide-[#E5EFE7] max-w-xl">
              <div className="flex flex-col items-center text-center px-2">
                <Store className="h-6 w-6 text-[#1F7A4D] mb-2" />
                <span className="text-xs sm:text-sm font-semibold text-[#1F2937] leading-snug">
                  Dark Store Operations
                </span>
              </div>
              <div className="flex flex-col items-center text-center px-2">
                <ShieldCheck className="h-6 w-6 text-[#1F7A4D] mb-2" />
                <span className="text-xs sm:text-sm font-semibold text-[#1F2937] leading-snug">
                  OTP &amp; Handover Security
                </span>
              </div>
              <div className="flex flex-col items-center text-center px-2">
                <Wallet className="h-6 w-6 text-[#1F7A4D] mb-2" />
                <span className="text-xs sm:text-sm font-semibold text-[#1F2937] leading-snug">
                  Transparent Payouts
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
                    {authMode === 'login' ? 'Partner Login' : 'Partner Application'}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#6B7280] mt-1">
                    {authMode === 'login'
                      ? 'Store owners, managers & pickers'
                      : 'Apply to open a FirstStore dark store'}
                  </p>
                </div>

                {authMode === 'login' && (
                  <div className="mb-4 grid grid-cols-2 rounded-full bg-[#F2F8F4] p-1">
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('firebase');
                        setError('');
                      }}
                      className={`min-h-[38px] rounded-full text-xs font-bold transition ${
                        loginMethod === 'firebase'
                          ? 'bg-[#1F7A4D] text-white shadow-sm'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      Google / Email
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('pin');
                        setError('');
                      }}
                      className={`min-h-[38px] rounded-full text-xs font-bold transition ${
                        loginMethod === 'pin'
                          ? 'bg-[#1F7A4D] text-white shadow-sm'
                          : 'text-[#4B5563]'
                      }`}
                    >
                      4-Digit PIN
                    </button>
                  </div>
                )}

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

                {authMode === 'login' ? (
                  loginMethod === 'firebase' ? (
                    <>
                      <form onSubmit={handleEmailLogin} className="space-y-3">
                        <div className="relative">
                          <Mail className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B7280]" />
                          <input
                            type="email"
                            autoComplete="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="Email Address"
                            aria-label="Email Address"
                            className="min-h-[46px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
                          />
                        </div>

                        <div className="relative">
                          <Lock className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B7280]" />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Password"
                            aria-label="Password"
                            className="min-h-[46px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-10 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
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

                        <button
                          type="submit"
                          disabled={busy}
                          className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#1F7A4D] hover:bg-[#165A38] px-4 py-3 text-sm font-bold text-white transition-colors disabled:opacity-60"
                        >
                          <span>{busy ? 'Signing in...' : 'Login'}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </form>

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
                  ) : (
                    <form onSubmit={handlePinLogin} className="space-y-3">
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B7280]" />
                        <input
                          type="tel"
                          inputMode="numeric"
                          maxLength={10}
                          value={pinPhone}
                          onChange={(e) => setPinPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                          placeholder="10-digit Mobile Number"
                          aria-label="Mobile Number"
                          className="min-h-[46px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
                        />
                      </div>

                      <div className="relative">
                        <KeyRound className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B7280]" />
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={pin}
                          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                          placeholder="4-digit Staff PIN"
                          aria-label="4-Digit PIN"
                          className="min-h-[46px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2.5 text-sm tracking-[0.35em] text-[#1F2937] outline-none focus:border-[#1F7A4D] focus:ring-2 focus:ring-[#1F7A4D]/20"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#1F7A4D] hover:bg-[#165A38] px-4 py-3 text-sm font-bold text-white transition-colors disabled:opacity-60"
                      >
                        <span>{busy ? 'Signing in...' : 'Sign In with PIN'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </form>
                  )
                ) : (
                  <>
                    <form onSubmit={handleRegisterSubmit} className="space-y-3">
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B7280]" />
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Full Name"
                          aria-label="Full Name"
                          className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D]"
                        />
                      </div>

                      <div className="relative">
                        <Building2 className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6B7280]" />
                        <input
                          type="text"
                          value={businessName}
                          onChange={(e) => setBusinessName(e.target.value)}
                          placeholder="Store / Franchise Name"
                          aria-label="Store or Franchise Name"
                          className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D]"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B7280]" />
                          <input
                            type="tel"
                            inputMode="numeric"
                            maxLength={10}
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            placeholder="Mobile (10 digits)"
                            aria-label="Mobile Number"
                            className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-9 pr-2.5 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D]"
                          />
                        </div>
                        <div className="relative">
                          <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#6B7280]" />
                          <input
                            type="text"
                            value={city}
                            onChange={(e) => setCity(e.target.value)}
                            placeholder="City"
                            aria-label="City"
                            className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-9 pr-2.5 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D]"
                          />
                        </div>
                      </div>

                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Store Address"
                        aria-label="Store Address"
                        className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D]"
                      />

                      {!googleIdToken && (
                        <>
                          <div className="relative">
                            <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#6B7280]" />
                            <input
                              type="email"
                              autoComplete="email"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="Email Address"
                              aria-label="Email Address"
                              className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-3 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D]"
                            />
                          </div>
                          <div className="relative">
                            <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-[#6B7280]" />
                            <input
                              type={showPassword ? 'text' : 'password'}
                              autoComplete="new-password"
                              value={password}
                              onChange={(e) => setPassword(e.target.value)}
                              placeholder="Password (min 6 chars)"
                              aria-label="Password"
                              className="min-h-[42px] w-full rounded-xl border border-[#D1D5DB] bg-white pl-10 pr-10 py-2 text-sm text-[#1F2937] outline-none focus:border-[#1F7A4D]"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              className="absolute right-3 top-2.5 text-[#6B7280] hover:text-[#1F2937] p-0.5"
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

                      <label className="flex items-start gap-2 text-xs text-[#4B5563] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={consent}
                          onChange={(e) => setConsent(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-[#D1D5DB] text-[#1F7A4D]"
                        />
                        <span>I accept the FirstStore Partner terms &amp; privacy policy.</span>
                      </label>

                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[46px] w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#1F7A4D] hover:bg-[#165A38] px-4 py-3 text-sm font-bold text-white transition-colors disabled:opacity-60"
                      >
                        <span>{busy ? 'Submitting...' : 'Submit Application'}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </form>

                    {!googleIdToken && (
                      <>
                        <div className="relative flex items-center py-3">
                          <div className="flex-grow border-t border-[#E5E0D8]" />
                          <span className="mx-3 shrink-0 text-xs font-medium text-[#6B7280]">or</span>
                          <div className="flex-grow border-t border-[#E5E0D8]" />
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleGoogleAction}
                          className="min-h-[44px] w-full flex items-center justify-center gap-3 rounded-full border border-[#D1D5DB] bg-white px-4 py-2 text-sm font-semibold text-[#1F2937] hover:bg-[#FAF7F4]"
                        >
                          <GoogleLogo />
                          <span>Continue with Google</span>
                        </button>
                      </>
                    )}
                  </>
                )}

                <div className="mt-4 text-center text-xs text-[#4B5563]">
                  {authMode === 'login' ? (
                    <>
                      Want to open a FirstStore franchise?{' '}
                      <button
                        type="button"
                        onClick={() => switchAuthMode('register')}
                        className="font-semibold text-[#1F7A4D] hover:underline"
                      >
                        Apply as a Partner
                      </button>
                    </>
                  ) : (
                    <>
                      Already a partner?{' '}
                      <button
                        type="button"
                        onClick={() => switchAuthMode('login')}
                        className="font-semibold text-[#1F7A4D] hover:underline"
                      >
                        Login
                      </button>
                    </>
                  )}
                </div>
              </div>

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
      </section>

      {/* Blinkit Partner-inspired Opportunities Grid */}
      <section className="py-16 px-4 sm:px-8 lg:px-12 max-w-6xl mx-auto">
        <div className="max-w-2xl mb-8">
          <p className="text-xs font-bold uppercase tracking-widest text-[#1F7A4D]">
            Opportunities
          </p>
          <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-[#132A1C]">
            Opportunities to grow with FirstStore
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {OPPORTUNITIES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="rounded-2xl bg-white border border-[#E5EFE7] p-6 shadow-sm flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="h-11 w-11 rounded-xl bg-[#E8F5EC] text-[#1F7A4D] flex items-center justify-center mb-4">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-[#132A1C]">{item.title}</h3>
                  <p className="mt-1.5 text-xs sm:text-sm text-[#4B5563] leading-relaxed">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    switchAuthMode('register');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1F7A4D] hover:underline self-start"
                >
                  Apply now <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* How Partnering Works */}
      <section
        id="how-partnering-works"
        className="py-16 px-4 sm:px-8 lg:px-12 bg-white border-y border-[#E5EFE7]"
      >
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-8">
            <p className="text-xs font-bold uppercase tracking-widest text-[#1F7A4D]">
              Program Overview
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-[#132A1C]">
              From application to live store
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {STEPS.map((st) => (
              <div
                key={st.num}
                className="rounded-2xl bg-[#F6FAF7] border border-[#E5EFE7] p-6 space-y-2.5"
              >
                <span className="inline-block text-xs font-extrabold text-[#1F7A4D]">{st.num}</span>
                <h3 className="text-base font-bold text-[#132A1C]">{st.title}</h3>
                <p className="text-xs sm:text-sm text-[#4B5563] leading-relaxed">{st.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQs */}
      <section className="py-16 px-4 sm:px-8 lg:px-12 max-w-4xl mx-auto">
        <h2 className="text-2xl sm:text-3xl font-extrabold text-[#132A1C] text-center mb-8">
          Frequently Asked Questions
        </h2>
        <div className="space-y-3">
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={faq.q}
                className="rounded-2xl bg-white border border-[#E5EFE7] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-bold text-sm text-[#132A1C]"
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#1F7A4D] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-xs sm:text-sm text-[#4B5563] leading-relaxed">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <footer className="border-t border-[#E5EFE7] bg-white py-8 px-4 sm:px-8 lg:px-12">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <FirstStoreMark size="md" />
          <p className="text-xs text-[#6B7280]">
            FirstStore Partner Portal — Franchise &amp; Dark Store Operations
          </p>
        </div>
      </footer>
    </div>
  );
}
