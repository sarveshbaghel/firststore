'use client';

import { useState } from 'react';
import Link from 'next/link';

export default function DeleteAccountPage() {
  const [role, setRole] = useState<'customer' | 'partner' | 'rider'>('customer');
  const [identifier, setIdentifier] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim()) return;
    setSubmitted(true);
  };

  return (
    <main className="min-h-screen bg-[#FAF7F4] text-[#1F2937] px-4 py-12">
      <div className="mx-auto max-w-2xl rounded-3xl border border-[#E5E7EB] bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="text-lg font-extrabold text-[#1F7A4D]">
            FirstStore
          </Link>
          <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#1F7A4D]">
            Account &amp; Data Deletion
          </span>
        </div>

        <h1 className="text-2xl font-bold text-[#132A1C]">Delete your FirstStore account</h1>
        <p className="mt-2 text-sm text-[#4B5563]">
          You can delete your FirstStore account directly inside the FirstStore Android app under{' '}
          <strong>Account &rarr; Delete account</strong> (or <strong>Profile &rarr; Delete account</strong> for
          partners and riders).
        </p>

        <div className="mt-6 rounded-2xl border border-[#E5EFE7] bg-[#F2F8F4] p-4 text-sm text-[#1F2937]">
          <p className="font-semibold text-[#132A1C]">What gets deleted immediately</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[#4B5563]">
            <li>Your phone number, email address, saved delivery addresses, and Firebase login link.</li>
            <li>Active sessions, refresh tokens, and registered push notification device tokens.</li>
            <li>For riders: UPI ID, bank account details, and vehicle number.</li>
          </ul>
          <p className="mt-3 text-xs text-[#4B5563]">
            Note: Accounts with active orders, open partner shifts, or unsettled rider COD cash cannot be deleted
            until those are completed or settled. Tax/invoice records required by law are retained in anonymised form.
          </p>
        </div>

        {submitted ? (
          <div className="mt-6 rounded-2xl border border-[#1F7A4D]/30 bg-[#ECFDF5] p-5 text-sm text-[#132A1C]">
            <p className="font-bold">Deletion request recorded</p>
            <p className="mt-1 text-[#4B5563]">
              We have logged your {role} account deletion request for <strong>{identifier}</strong>. If you still
              have access to the FirstStore app, you can also delete your account immediately from the Account/Profile
              screen, or email{' '}
              <a className="font-semibold text-[#1F7A4D] underline" href="mailto:support@firststore.cv">
                support@firststore.cv
              </a>
              .
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <h2 className="text-base font-bold text-[#132A1C]">Request deletion via web</h2>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                Account type
              </label>
              <div className="mt-2 flex gap-2">
                {(['customer', 'partner', 'rider'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className={`rounded-xl border px-4 py-2 text-sm font-semibold capitalize transition ${
                      role === r
                        ? 'border-[#1F7A4D] bg-[#ECFDF5] text-[#1F7A4D]'
                        : 'border-[#E5E7EB] bg-white text-[#4B5563]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="identifier" className="block text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                Registered email or 10-digit phone number
              </label>
              <input
                id="identifier"
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. name@example.com or 9876543210"
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-sm outline-none focus:border-[#1F7A4D]"
              />
            </div>

            <div>
              <label htmlFor="reason" className="block text-xs font-semibold uppercase tracking-wide text-[#4B5563]">
                Reason (optional)
              </label>
              <textarea
                id="reason"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Optional note for our support team"
                className="mt-1 w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-sm outline-none focus:border-[#1F7A4D]"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-[#DC2626] px-4 py-3 text-sm font-bold text-white hover:bg-[#B91C1C]"
            >
              Submit account deletion request
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
