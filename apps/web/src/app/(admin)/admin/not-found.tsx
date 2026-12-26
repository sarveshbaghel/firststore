import React from 'react';
import Link from 'next/link';

export default function AdminNotFound() {
  return (
    <div className="min-h-dvh flex items-center justify-center bg-[#FAF7F4] px-4 text-center">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-4">
        <p className="text-xs font-bold uppercase tracking-widest text-[#1F7A4D]">404</p>
        <h1 className="text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="text-sm text-slate-600">The requested admin route was not found.</p>
        <Link
          href="/admin"
          className="inline-flex rounded-xl bg-[#1F7A4D] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}
