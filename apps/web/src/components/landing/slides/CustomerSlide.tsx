'use client';

import React from 'react';
import { formatINR } from '@firststore/shared';
import { Clock, MapPin, Package, Search, ShoppingCart } from 'lucide-react';

const SAMPLE_PRODUCTS = [
  { id: 'p1', name: 'Amul Taaza Milk', pack: '1 L', price: 54, mrp: 56, qty: 1 },
  { id: 'p2', name: 'Brown Bread', pack: '400 g', price: 48, mrp: 55, qty: 0 },
  { id: 'p3', name: 'Organic Tomatoes', pack: '500 g', price: 32, mrp: 40, qty: 2 },
  { id: 'p4', name: 'Farm Fresh Eggs', pack: '6 pcs', price: 58, mrp: 65, qty: 0 },
];

export function CustomerSlide() {
  return (
    <div className="bg-[#FAF7F4] text-[#1F2937] h-full flex flex-col">
      {/* Blinkit-style Customer Top Bar */}
      <div className="bg-white border-b border-[#E5E7EB] px-3 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-extrabold text-[#165B39] shrink-0">FirstStore</span>
          <span className="text-[10px] text-[#4B5563] truncate flex items-center gap-1">
            <MapPin className="h-2.5 w-2.5 text-[#1F7A4D] shrink-0" />
            12 min · Malviya Nagar
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-2 py-1 text-[10px] text-[#6B7280]">
            <Search className="h-2.5 w-2.5" />
            Search milk, bread...
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#1F7A4D] px-2 py-1 text-[10px] font-bold text-white">
            <ShoppingCart className="h-2.5 w-2.5" />3
          </span>
        </div>
      </div>

      {/* Mini Hero Banner */}
      <div className="p-2.5 space-y-2.5 flex-1 overflow-hidden">
        <div
          className="rounded-xl px-3.5 py-2.5 text-white flex items-center justify-between gap-3"
          style={{
            background: 'linear-gradient(125deg, #165B39 0%, #1F7A4D 60%, #2E9A65 100%)',
          }}
        >
          <div className="space-y-1">
            <span className="inline-block rounded-full bg-white/15 px-2 py-0.5 text-[9px] font-bold uppercase">
              12 Min Delivery
            </span>
            <p className="text-xs font-extrabold leading-tight">
              Groceries &amp; essentials in minutes
            </p>
          </div>
          <img
            src="/images/banners/hero-delivery-person.jpg"
            alt="FirstStore delivery"
            className="h-14 w-20 rounded-lg object-cover shrink-0 shadow"
          />
        </div>

        {/* Blinkit-style Product Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {SAMPLE_PRODUCTS.map((p) => (
            <div
              key={p.id}
              className="bg-white border border-[#E5E7EB] rounded-lg p-2 flex flex-col justify-between"
            >
              <div>
                <div className="h-10 rounded bg-[#F9FAFB] mb-1.5 flex items-center justify-center">
                  <Package className="h-4 w-4 text-[#1F7A4D]/60" />
                </div>
                <div className="inline-flex items-center gap-0.5 rounded bg-[#F3F4F6] px-1 py-0.5 text-[8px] font-bold text-[#374151] mb-1">
                  <Clock className="h-2 w-2 text-[#1F7A4D]" />
                  12 MINS
                </div>
                <div className="text-[10px] font-semibold text-[#1F2937] truncate">{p.name}</div>
                <div className="text-[9px] text-[#6B7280]">{p.pack}</div>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span className="text-[10px] font-bold text-[#1F2937]">
                  {formatINR(p.price)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[9px] font-extrabold ${
                    p.qty > 0
                      ? 'bg-[#1F7A4D] text-white'
                      : 'border border-[#1F7A4D] bg-[#ECFDF5] text-[#1F7A4D]'
                  }`}
                >
                  {p.qty > 0 ? p.qty : 'ADD'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
