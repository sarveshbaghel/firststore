import React from 'react';

export function FirstStoreLogo({
  size = 'md',
  tone = 'light',
}: {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'light' | 'dark';
}) {
  const iconBox =
    size === 'sm'
      ? 'h-7 w-7 rounded-lg'
      : size === 'lg'
      ? 'h-10 w-10 rounded-xl'
      : 'h-8 w-8 rounded-lg';

  const textSize =
    size === 'sm'
      ? 'text-sm'
      : size === 'lg'
      ? 'text-xl'
      : 'text-base';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`${iconBox} bg-[#1F7A4D] border border-emerald-400/30 flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4 text-white"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4 7h16l-1.5 11.5a2 2 0 0 1-2 1.5H7.5a2 2 0 0 1-2-1.5L4 7Z" />
          <path d="M9 7V5a3 3 0 0 1 6 0v2" />
        </svg>
      </span>
      <span
        className={`${textSize} font-bold tracking-tight ${
          tone === 'light' ? 'text-white' : 'text-[#1F2937]'
        }`}
      >
        FirstStore
      </span>
    </span>
  );
}
