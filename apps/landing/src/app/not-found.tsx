import React from 'react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#0B1F16] px-4 text-center text-white">
      <div className="max-w-md rounded-2xl border border-emerald-300/20 bg-[#10291D] p-8 space-y-4">
        <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">404</p>
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p className="text-sm text-emerald-100/75">
          The page you are looking for does not exist or has moved.
        </p>
        <Link
          href="/"
          className="inline-flex rounded-full bg-[#1F7A4D] hover:bg-[#165B39] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Back to FirstStore
        </Link>
      </div>
    </div>
  );
}
