import React from 'react';
import { ArrowUpRight, Bike, CheckCircle2, ClipboardCheck, PackageCheck, ShoppingBag } from 'lucide-react';
import { FirstStoreLogo } from '@/components/landing/FirstStoreLogo';
import { LaptopShowcase } from '@/components/landing/LaptopShowcase';
import { PLATFORM_APPS } from '@/lib/apps-data';

const ORDER_STEPS = [
  {
    step: '01',
    title: 'Order',
    description:
      'A customer picks items from the nearest serviceable store and places an order with UPI or cash on delivery.',
    icon: ShoppingBag,
  },
  {
    step: '02',
    title: 'Pack',
    description:
      'The franchise partner accepts the order, packs items against a live timer, and generates a 4-digit handover code.',
    icon: PackageCheck,
  },
  {
    step: '03',
    title: 'Deliver',
    description:
      'A nearby rider accepts the dispatch offer, picks up with the handover code, and completes delivery with a customer OTP.',
    icon: Bike,
  },
  {
    step: '04',
    title: 'Settle',
    description:
      'Cash collected is logged on the rider COD ledger, and head office reviews store payouts and order settlements.',
    icon: ClipboardCheck,
  },
];

export default function LandingPage() {
  return (
    <main className="min-h-screen bg-[#0B1F16] text-white">
      <LaptopShowcase />

      {/* Section 2: How an order moves */}
      <section
        id="how-it-works"
        className="bg-[#FAF7F4] text-[#1F2937] py-20 px-5 sm:px-8 lg:px-10 border-t border-[#E5E7EB]"
      >
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-[#1F7A4D]">
              End-to-End Flow
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[#1F2937]">
              How an order moves
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#4B5563]">
              Every order passes through connected apps backed by one shared Express API.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {ORDER_STEPS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-[#E5E7EB] bg-white p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#1F7A4D]">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="text-xs font-bold text-[#4B5563]">{item.step}</span>
                    </div>
                    <h3 className="mt-5 text-lg font-bold text-[#1F2937]">{item.title}</h3>
                    <p className="mt-2 text-sm text-[#4B5563] leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 3: App Links */}
      <section
        id="apps"
        className="bg-white text-[#1F2937] py-20 px-5 sm:px-8 lg:px-10 border-t border-[#E5E7EB]"
      >
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-widest text-[#1F7A4D]">
              Platform Applications
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-bold tracking-tight text-[#1F2937]">
              Explore the apps
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLATFORM_APPS.map((app) => (
              <div
                key={app.id}
                className="rounded-2xl border border-[#E5E7EB] bg-[#FAF7F4] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-[#1F2937]">{app.name}</h3>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E5E7EB] px-2.5 py-0.5 text-xs font-medium text-[#4B5563]">
                      <CheckCircle2 className="h-3 w-3 text-[#1F7A4D]" />
                      {app.role}
                    </span>
                  </div>
                  <p className="text-sm text-[#4B5563]">{app.description}</p>
                </div>

                {app.url ? (
                  <a
                    href={app.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1F7A4D] hover:bg-[#165B39] px-4 py-2.5 text-sm font-semibold text-white shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F7A4D]"
                  >
                    Open app
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                ) : (
                  <span
                    aria-disabled="true"
                    title="Configure app URL in environment variables"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500 shrink-0 cursor-not-allowed"
                  >
                    Open app
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0B1F16] text-emerald-100/75 border-t border-emerald-300/15 py-10 px-5 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <FirstStoreLogo size="sm" tone="light" />
          <a href="/admin">Admin</a>
          <p className="text-xs text-emerald-100/60">
            FirstStore Quick Commerce Platform — Customer, Partner &amp; Rider
          </p>
        </div>
      </footer>
    </main>
  );
}
