'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Bike, ChevronLeft, ChevronRight, Store, User } from 'lucide-react';
import MacbookClose from './MacbookClose';
import { PLATFORM_APPS, type AppId } from '@/lib/apps-data';
import { CustomerSlide } from './slides/CustomerSlide';
import { PartnerSlide } from './slides/PartnerSlide';
import { RiderSlide } from './slides/RiderSlide';

const SCREENS = [
  { id: 'customer' as AppId, name: 'Customer', url: PLATFORM_APPS[0]?.url || '', Screen: CustomerSlide },
  { id: 'partner' as AppId, name: 'Partner', url: PLATFORM_APPS[1]?.url || '', Screen: PartnerSlide },
  { id: 'rider' as AppId, name: 'Rider', url: PLATFORM_APPS[2]?.url || '', Screen: RiderSlide },
] as const;

function getAppIcon(id: AppId) {
  switch (id) {
    case 'customer':
      return User;
    case 'partner':
      return Store;
    case 'rider':
      return Bike;
  }
}

function Screens({ active }: { active: number }) {
  return (
    <div className="h-full w-full overflow-hidden bg-white text-left">
      <div
        className="flex h-full transition-transform duration-500 ease-in-out motion-reduce:transition-none"
        style={{ transform: `translateX(-${active * 100}%)` }}
      >
        {SCREENS.map(({ name, url, Screen }, i) => (
          <div
            key={name}
            className="h-full w-full shrink-0 overflow-hidden"
            style={{
              visibility: active === i ? 'visible' : 'hidden',
              transition: 'visibility 0.5s',
            }}
          >
            {url ? (
              <a
                href={url}
                aria-label={`Open ${name} app`}
                className="group relative block h-full w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500"
              >
                <Screen />
                <span className="pointer-events-none absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#0B1F16]/85 px-3 py-1 text-[11px] font-semibold text-white opacity-0 group-hover:opacity-100 transition-opacity shadow">
                  Open {name} <ArrowUpRight className="h-3 w-3" />
                </span>
              </a>
            ) : (
              <div className="h-full w-full">
                <Screen />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function FirstStoreMacbook({ progress = 0 }: { progress?: number }) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const id = setInterval(() => {
      setActive((prev) => (prev + 1) % SCREENS.length);
    }, 4500);
    return () => clearInterval(id);
  }, [paused]);

  const handlePrev = () => setActive((prev) => (prev === 0 ? SCREENS.length - 1 : prev - 1));
  const handleNext = () => setActive((prev) => (prev === SCREENS.length - 1 ? 0 : prev + 1));

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="w-full flex flex-col items-center"
    >
      {/* Tabs & Arrows outside the laptop */}
      <div className="relative z-30 mb-3 flex items-center justify-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={handlePrev}
          aria-label="Previous app"
          className="h-8 w-8 rounded-full border border-emerald-300/25 bg-[#10291D]/90 text-emerald-100 hover:bg-[#163828] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div
          role="tablist"
          aria-label="Platform applications"
          className="inline-flex rounded-full border border-emerald-300/20 bg-[#10291D]/90 p-1 gap-1"
        >
          {SCREENS.map(({ id, name }, i) => {
            const Icon = getAppIcon(id);
            const selected = active === i;
            return (
              <button
                key={name}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActive(i)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  selected
                    ? 'bg-[#1F7A4D] text-white'
                    : 'text-emerald-100/75 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{name}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleNext}
          aria-label="Next app"
          className="h-8 w-8 rounded-full border border-emerald-300/25 bg-[#10291D]/90 text-emerald-100 hover:bg-[#163828] flex items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <MacbookClose progress={progress} screen={<Screens active={active} />} />
    </div>
  );
}
