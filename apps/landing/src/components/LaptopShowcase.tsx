'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Radio, ShieldCheck, Wallet } from 'lucide-react';
import { FirstStoreLogo } from './FirstStoreLogo';
import FirstStoreMacbook from './FirstStoreMacbook';
import { PLATFORM_APPS } from '@/lib/apps-data';

export function LaptopShowcase() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  const customerUrl = PLATFORM_APPS[0]?.url || '';
  const partnerUrl = PLATFORM_APPS[1]?.url || '';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);

    if (mq.matches) {
      setProgress(0);
      return () => mq.removeEventListener('change', onChange);
    }

    const update = () => {
      const track = trackRef.current;
      if (!track) return;
      const scrollable = track.offsetHeight - window.innerHeight;
      if (scrollable <= 0) {
        setProgress(0);
        return;
      }
      const raw = -track.getBoundingClientRect().top / scrollable;
      // 0..0.82 closes the lid, 0.82..1.0 holds closed before releasing sticky pin
      const p = Math.min(1, Math.max(0, raw / 0.82));
      setProgress(p);
    };

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();

    return () => {
      mq.removeEventListener('change', onChange);
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return (
    <div
      ref={trackRef}
      className={reducedMotion ? 'relative' : 'relative h-[220vh]'}
    >
      <section
        aria-label="FirstStore platform overview"
        className="hero-grid-bg sticky top-0 min-h-dvh w-full overflow-hidden flex flex-col justify-between"
      >
        {/* Soft green glow on the right */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 top-1/2 -translate-y-1/2 h-[480px] w-[480px] rounded-full bg-[#1F7A4D]/30 blur-[120px]"
        />

        {/* Top Navbar */}
        <header className="relative z-20 w-full border-b border-emerald-300/10">
          <div className="mx-auto max-w-[1280px] px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
            <FirstStoreLogo size="md" tone="light" />

            <nav
              aria-label="Primary"
              className="hidden min-[900px]:flex items-center gap-7 text-sm font-medium text-emerald-100/80"
            >
              <a href="#features" className="hover:text-white transition-colors">
                Features
              </a>
              <a href="#apps" className="hover:text-white transition-colors">
                Apps
              </a>
              <a href="#how-it-works" className="hover:text-white transition-colors">
                How it works
              </a>
            </nav>

            {customerUrl ? (
              <a
                href={customerUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#1F7A4D] hover:bg-[#165B39] px-4 py-2 text-xs sm:text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
              >
                Open app
                <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F7A4D]/50 px-4 py-2 text-xs sm:text-sm font-semibold text-white/70">
                Open app
              </span>
            )}
          </div>
        </header>

        {/* Main Centered Hero Container */}
        <div className="relative z-10 mx-auto w-full max-w-[1280px] px-5 sm:px-8 py-6 min-[900px]:py-4 flex-1 flex items-center">
          <div className="w-full grid grid-cols-1 min-[900px]:grid-cols-12 gap-8 min-[900px]:gap-6 items-center">
            {/* Left Column (~40%) */}
            <div className="min-[900px]:col-span-5 space-y-5">
              <div className="space-y-2">
                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.08]">
                  <span className="text-white block">Quick Commerce</span>
                  <span className="text-[#86EFAC] block">Store Platform</span>
                </h1>
                <p className="text-sm sm:text-base text-emerald-100/75 font-medium">
                  Fast. Reliable. Local.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-0.5">
                {customerUrl ? (
                  <a
                    href={customerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1F7A4D] hover:bg-[#165B39] px-5 py-2.5 text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    Order now
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1F7A4D]/60 px-5 py-2.5 text-sm font-semibold text-white/75">
                    Order now
                  </span>
                )}

                {partnerUrl ? (
                  <a
                    href={partnerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/35 hover:border-emerald-300/70 hover:bg-white/5 px-5 py-2.5 text-sm font-semibold text-emerald-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    Become a partner
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 px-5 py-2.5 text-sm font-semibold text-emerald-50/60">
                    Become a partner
                  </span>
                )}
              </div>

              <div id="features" className="flex flex-wrap gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-[#112D20] px-3 py-1.5 text-xs font-medium text-emerald-100">
                  <Radio className="h-3.5 w-3.5 text-emerald-300" />
                  Live order tracking
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-[#112D20] px-3 py-1.5 text-xs font-medium text-emerald-100">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
                  OTP-checked delivery
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/20 bg-[#112D20] px-3 py-1.5 text-xs font-medium text-emerald-100">
                  <Wallet className="h-3.5 w-3.5 text-emerald-300" />
                  Cash on delivery ledger
                </span>
              </div>
            </div>

            {/* Right Column (~60%): 3D MacBook */}
            <div className="min-[900px]:col-span-7">
              <FirstStoreMacbook progress={progress} />
            </div>
          </div>
        </div>

        <div aria-hidden="true" className="h-4" />
      </section>
    </div>
  );
}
