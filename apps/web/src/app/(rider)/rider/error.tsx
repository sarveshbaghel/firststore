'use client';

import React from 'react';

export default function RiderError({
  error,
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center p-6 text-center space-y-4 bg-background">
      <h1 className="text-xl font-bold text-text-primary">Something went wrong</h1>
      <p className="text-sm text-text-secondary max-w-md">{error.message || 'Unexpected error occurred.'}</p>
      <button
        type="button"
        onClick={reset}
        className="min-h-[44px] px-6 rounded-xl bg-primary text-white text-sm font-bold"
      >
        Try Again
      </button>
    </div>
  );
}
