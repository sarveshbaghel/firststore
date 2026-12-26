'use client';

import React from 'react';
import Link from 'next/link';
import { AlertTriangle, LogOut, ShieldCheck } from 'lucide-react';
import { useRider } from '@/lib/rider/rider-context';

export default function RiderProfilePage() {
  const { rider, logout } = useRider();
  if (!rider) return null;

  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;

  return (
    <div className="space-y-4">
      <div className="bg-surface rounded-2xl border border-border p-5 space-y-2 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold">{rider.name}</h1>
            <p className="text-xs text-text-secondary">
              {rider.riderCode} • {rider.phone} • {rider.city}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-background border border-border text-xs font-bold uppercase">
            {rider.status}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border text-center">
          <div>
            <p className="text-xs text-text-secondary">Rating</p>
            <p className="text-base font-bold">{rider.rating.toFixed(1)}</p>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Acceptance</p>
            <p className="text-base font-bold">{rider.acceptanceRate}%</p>
          </div>
          <div>
            <p className="text-xs text-text-secondary">Deliveries</p>
            <p className="text-base font-bold">{rider.deliveriesCount}</p>
          </div>
        </div>
      </div>

      <div className="bg-surface rounded-2xl border border-border p-4 space-y-2 shadow-sm">
        <h2 className="text-base font-bold">Vehicle & Payout</h2>
        <p className="text-sm">
          Vehicle: <span className="font-semibold uppercase">{rider.vehicleType}</span>{' '}
          {rider.vehicleNumber ? `(${rider.vehicleNumber})` : ''}
        </p>
        <p className="text-sm text-text-secondary">
          Payout: {rider.payout?.upiId || rider.payout?.bankAccount || 'Not set'}
        </p>
      </div>

      <div className="bg-surface rounded-2xl border border-border p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-primary" /> KYC Documents
          </h2>
          <Link href="/rider/onboarding" className="text-xs font-bold text-primary underline">
            Update KYC
          </Link>
        </div>
        {rider.documents.length === 0 ? (
          <p className="text-sm text-text-secondary">No documents uploaded yet.</p>
        ) : (
          <div className="divide-y divide-border">
            {rider.documents.map((doc, idx) => {
              const expSoon =
                doc.expiryDate && new Date(doc.expiryDate).getTime() - Date.now() < thirtyDaysMs;
              return (
                <div key={`${doc.type}-${idx}`} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <p className="font-semibold capitalize">{doc.type.replace(/_/g, ' ')}</p>
                    {expSoon && (
                      <p className="text-xs text-amber-700 flex items-center gap-1 font-medium">
                        <AlertTriangle className="h-3.5 w-3.5" /> Expiring within 30 days
                      </p>
                    )}
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-background border border-border">
                    {doc.status}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={logout}
        className="w-full min-h-[48px] rounded-xl border border-red-200 bg-red-50 text-red-700 font-bold text-sm flex items-center justify-center gap-2"
      >
        <LogOut className="h-4 w-4" /> Log Out
      </button>

      <p className="text-center text-xs text-text-secondary">FirstStore Rider PWA v0.1.0</p>
    </div>
  );
}
