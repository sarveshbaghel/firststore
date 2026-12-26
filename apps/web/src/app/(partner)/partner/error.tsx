'use client';

import React from 'react';
import Link from 'next/link';

export default function PartnerError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#F2F8F4] px-4 text-center">
      <div className="max-w-md rounded-2xl border border-[#E5EFE7] bg-white p-8 shadow-sm space-y-4">
        <h1 className="text-xl font-bold text-[#132A1C]">Something went wrong</h1>
        <p className="text-sm text-[#4B5563]">
          Unable to load this partner view. Please retry.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl bg-[#1F7A4D] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Try again
          </button>
          <Link
            href="/partner"
            className="rounded-xl border border-[#E5EFE7] px-5 py-2.5 text-sm font-semibold text-[#132A1C]"
          >
            Orders
          </Link>
        </div>
      </div>
    </div>
  );
}
