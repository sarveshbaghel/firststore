'use client';

import Link from 'next/link';
import { ShieldAlert } from 'lucide-react';

export default function ForbiddenPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
        <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900 mb-2">403 — Access Denied</h1>
        <p className="text-sm text-slate-600 mb-6">
          Your role does not have permission to view this module. This attempt has been logged.
        </p>
        <Link
          href="/admin"
          className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-espresso-600 hover:bg-espresso-700 text-white text-sm font-medium"
        >
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
