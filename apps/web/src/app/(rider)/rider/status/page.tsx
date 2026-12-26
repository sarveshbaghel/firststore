'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Clock, XCircle } from 'lucide-react';

function RiderStatusContent() {
  const params = useSearchParams();
  const state = params.get('state') || 'under_review';
  const reason = params.get('reason');
  const isRejected = state === 'rejected' || state === 'blocked';

  return (
    <div className="min-h-dvh bg-background flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-surface rounded-2xl border border-border shadow-lg p-6 sm:p-8 text-center space-y-4">
        {isRejected ? (
          <XCircle className="h-12 w-12 text-red-600 mx-auto" />
        ) : (
          <Clock className="h-12 w-12 text-accent mx-auto" />
        )}
        <h1 className="text-xl font-bold text-text-primary">
          {isRejected ? 'Account Action Required' : 'KYC Under Review'}
        </h1>
        <p className="text-sm text-text-secondary">
          {reason ||
            (isRejected
              ? 'Your rider KYC or account requires updates before you can go online.'
              : 'Your KYC documents are under review. Once approved, you can go online and accept deliveries.')}
        </p>
        <div className="flex flex-col sm:flex-row gap-2 justify-center">
          <Link
            href="/rider/onboarding"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl bg-primary text-white text-sm font-bold"
          >
            View / Update KYC
          </Link>
          <Link
            href="/rider/login"
            className="inline-flex items-center justify-center min-h-[44px] px-5 rounded-xl border border-border text-sm font-semibold"
          >
            Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function RiderStatusPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <RiderStatusContent />
    </Suspense>
  );
}
