'use client';

import React from 'react';
import Link from 'next/link';

export default function CustomerError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#FAF7F4] px-4 text-center">
      <div className="max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-8 shadow-sm space-y-4">
        <h1 className="text-xl font-bold text-[#1F2937]">Something went wrong</h1>
        <p className="text-sm text-[#4B5563]">
          We couldn&apos;t load this page right now. Please try again.
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl bg-[#1F7A4D] hover:bg-[#165B39] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Try again
          </button>
          <Link
            href="/shop"
            className="rounded-xl border border-[#E5E7EB] px-5 py-2.5 text-sm font-semibold text-[#1F2937]"
          >
            Store home
          </Link>
        </div>
      </div>
    </div>
  );
}
