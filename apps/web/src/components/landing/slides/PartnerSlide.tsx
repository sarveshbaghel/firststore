'use client';

import React from 'react';
import { ArrowRight, KeyRound, Lock, Mail, ShieldCheck, Store, Wallet } from 'lucide-react';

export function PartnerSlide() {
  return (
    <div
      className="h-full p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
      style={{
        background: 'linear-gradient(135deg, #EDF6EF 0%, #DFF0E3 55%, #C6E3CC 100%)',
      }}
    >
      {/* Left Partner Hero */}
      <div className="sm:col-span-7 space-y-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-extrabold text-[#165B39]">FirstStore</span>
          <span className="rounded-full bg-[#1F7A4D]/10 px-2 py-0.5 text-[9px] font-bold text-[#165B39]">
            Partner Program
          </span>
        </div>

        <h3 className="text-base sm:text-lg font-extrabold text-[#132A1C] leading-tight">
          Shape the future of quick commerce.
        </h3>
        <p className="text-[10px] text-[#3B5244]">
          Run a local FirstStore dark store with live order &amp; payout tools.
        </p>

        <span className="inline-flex items-center gap-1 rounded-full bg-[#1F7A4D] px-3 py-1 text-[10px] font-bold text-white">
          Become a Partner <ArrowRight className="h-3 w-3" />
        </span>

        <div className="rounded-xl bg-white/85 border border-white/80 p-2 grid grid-cols-3 gap-1 text-center">
          <div className="flex flex-col items-center">
            <Store className="h-3.5 w-3.5 text-[#1F7A4D] mb-0.5" />
            <span className="text-[8px] font-semibold text-[#1F2937]">Dark Stores</span>
          </div>
          <div className="flex flex-col items-center">
            <ShieldCheck className="h-3.5 w-3.5 text-[#1F7A4D] mb-0.5" />
            <span className="text-[8px] font-semibold text-[#1F2937]">Handover OTP</span>
          </div>
          <div className="flex flex-col items-center">
            <Wallet className="h-3.5 w-3.5 text-[#1F7A4D] mb-0.5" />
            <span className="text-[8px] font-semibold text-[#1F2937]">Payouts</span>
          </div>
        </div>
      </div>

      {/* Right Partner Login Card */}
      <div className="hidden sm:block sm:col-span-5">
        <div className="rounded-2xl bg-white border border-[#E5EFE7] p-3 shadow-md space-y-2">
          <div className="text-center">
            <p className="text-xs font-extrabold text-[#132A1C]">Partner Login</p>
            <p className="text-[9px] text-[#6B7280]">Owners, managers &amp; pickers</p>
          </div>

          <div className="grid grid-cols-2 rounded-full bg-[#F2F8F4] p-0.5 text-[9px] font-bold text-center">
            <span className="rounded-full bg-[#1F7A4D] text-white py-1">Google / Email</span>
            <span className="text-[#4B5563] py-1 flex items-center justify-center gap-0.5">
              <KeyRound className="h-2.5 w-2.5" /> PIN
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="rounded-lg border border-[#D1D5DB] px-2 py-1.5 flex items-center gap-1.5 text-[9px] text-[#6B7280]">
              <Mail className="h-3 w-3" /> partner@firststore.in
            </div>
            <div className="rounded-lg border border-[#D1D5DB] px-2 py-1.5 flex items-center gap-1.5 text-[9px] text-[#6B7280]">
              <Lock className="h-3 w-3" /> ••••••••
            </div>
            <div className="rounded-full bg-[#1F7A4D] text-white text-[10px] font-bold py-1.5 text-center">
              Login →
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
