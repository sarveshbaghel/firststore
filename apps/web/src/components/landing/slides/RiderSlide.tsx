'use client';

import React from 'react';
import { ArrowRight, Headphones, Lock, Mail, ShieldCheck, Wallet } from 'lucide-react';

export function RiderSlide() {
  return (
    <div
      className="h-full p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
      style={{
        background: 'linear-gradient(135deg, #EDF6EF 0%, #DFF0E3 55%, #C6E3CC 100%)',
      }}
    >
      {/* Left Rider Hero */}
      <div className="sm:col-span-7 space-y-2.5">
        <span className="text-xs font-extrabold text-[#165B39]">FirstStore</span>

        <h3 className="text-base sm:text-lg font-extrabold text-[#132A1C] leading-tight">
          Join as a FirstStore Rider
        </h3>
        <p className="text-[10px] text-[#3B5244]">Deliver freshness. Earn better.</p>

        <span className="inline-flex items-center gap-1 rounded-full bg-[#1F7A4D] px-3 py-1 text-[10px] font-bold text-white">
          Become a Rider <ArrowRight className="h-3 w-3" />
        </span>

        <div className="rounded-xl bg-white/85 border border-white/80 p-2 grid grid-cols-3 gap-1 text-center">
          <div className="flex flex-col items-center">
            <Wallet className="h-3.5 w-3.5 text-[#1F7A4D] mb-0.5" />
            <span className="text-[8px] font-semibold text-[#1F2937]">Earnings</span>
          </div>
          <div className="flex flex-col items-center">
            <ShieldCheck className="h-3.5 w-3.5 text-[#1F7A4D] mb-0.5" />
            <span className="text-[8px] font-semibold text-[#1F2937]">Safe Drops</span>
          </div>
          <div className="flex flex-col items-center">
            <Headphones className="h-3.5 w-3.5 text-[#1F7A4D] mb-0.5" />
            <span className="text-[8px] font-semibold text-[#1F2937]">Support</span>
          </div>
        </div>
      </div>

      {/* Right Rider Login Card */}
      <div className="hidden sm:block sm:col-span-5">
        <div className="rounded-2xl bg-white border border-[#E5EFE7] p-3 shadow-md space-y-2">
          <div className="text-center">
            <p className="text-xs font-extrabold text-[#132A1C]">Rider Login</p>
            <p className="text-[9px] text-[#6B7280]">Welcome back! Please login</p>
          </div>

          <div className="space-y-1.5">
            <div className="rounded-lg border border-[#D1D5DB] px-2 py-1.5 flex items-center gap-1.5 text-[9px] text-[#6B7280]">
              <Mail className="h-3 w-3" /> rider@firststore.in
            </div>
            <div className="rounded-lg border border-[#D1D5DB] px-2 py-1.5 flex items-center gap-1.5 text-[9px] text-[#6B7280]">
              <Lock className="h-3 w-3" /> ••••••••
            </div>
            <div className="rounded-full bg-[#1F7A4D] text-white text-[10px] font-bold py-1.5 text-center">
              Login →
            </div>
            <div className="rounded-full border border-[#D1D5DB] text-[#1F2937] text-[9px] font-semibold py-1 text-center">
              Continue with Google
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
