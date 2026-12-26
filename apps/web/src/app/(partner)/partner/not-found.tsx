import React from 'react';
import Link from 'next/link';

export default function PartnerNotFound() {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#F2F8F4] px-4 text-center">
      <div className="max-w-md rounded-2xl border border-[#E5EFE7] bg-white p-8 shadow-sm space-y-4">
        <p className="text-xs font-bold uppercase tracking-widest text-[#1F7A4D]">404</p>
        <h1 className="text-2xl font-bold text-[#132A1C]">Page not found</h1>
        <p className="text-sm text-[#4B5563]">This partner portal page does not exist.</p>
        <Link
          href="/partner"
          className="inline-flex rounded-xl bg-[#1F7A4D] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Back to Orders
        </Link>
      </div>
    </div>
  );
}
