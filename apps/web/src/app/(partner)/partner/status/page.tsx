'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Clock, XCircle } from 'lucide-react';

function StatusContent() {
  const params = useSearchParams();
  const state = params.get('state') || 'pending';
  const reason = params.get('reason');
  const isRejected = state === 'rejected';

  return (
    <div className="min-h-dvh bg-background flex items-center justify-center px-4 py-8">
      <div className="w-full max-w-md bg-surface rounded-2xl border border-border shadow-lg p-6 sm:p-8 text-center space-y-4">
        {isRejected ? (
          <XCircle className="h-12 w-12 text-red-600 mx-auto" />
        ) : (
          <Clock className="h-12 w-12 text-accent mx-auto" />
        )}
        <h1 className="text-xl font-bold text-text-primary">
          {isRejected ? 'Application Rejected' : 'Application Pending Review'}
        </h1>
        <p className="text-sm text-text-secondary">
          {reason ||
            (isRejected
              ? 'Your partner store application was not approved. Please contact FirstStore support.'
              : 'Your partner application has been submitted. You will be able to access your store dashboard once an admin approves it.')}
        </p>
        <Link
          href="/partner/login"
          className="inline-flex items-center justify-center min-h-[44px] px-6 rounded-xl bg-primary text-white text-sm font-bold"
        >
          Back to Login
        </Link>
      </div>
    </div>
  );
}

export default function PartnerStatusPage() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <StatusContent />
    </Suspense>
  );
}
