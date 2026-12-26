'use client';

import React from 'react';
import Link from 'next/link';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#0B1F16] px-4 text-center text-white">
      <div className="max-w-md rounded-2xl border border-emerald-300/20 bg-[#10291D] p-8 space-y-4">
        <h1 className="text-xl font-bold">Something went wrong</h1>
        <p className="text-sm text-emerald-100/75">
          We hit an unexpected issue loading this page. Please try again.
        </p>
        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-full bg-[#1F7A4D] hover:bg-[#165B39] px-5 py-2.5 text-sm font-semibold text-white"
          >
            Try again
          </button>
          <Link
            href="/"
            className="rounded-full border border-emerald-300/30 px-5 py-2.5 text-sm font-semibold text-emerald-100"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}
