'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, FileUp, ShieldAlert } from 'lucide-react';
import { riderFetch } from '@/lib/rider/api';
import { useRider } from '@/lib/rider/rider-context';

const DOC_TYPES = [
  { key: 'id_proof', label: 'Aadhaar / Voter ID' },
  { key: 'driving_licence', label: 'Driving Licence' },
  { key: 'vehicle_rc', label: 'Vehicle RC' },
  { key: 'insurance', label: 'Vehicle Insurance' },
  { key: 'selfie', label: 'Live Selfie' },
] as const;

export default function RiderOnboardingPage() {
  const router = useRouter();
  const { rider, refreshMe } = useRider();

  const [step, setStep] = useState(0);
  const [name, setName] = useState(rider?.name || '');
  const [city, setCity] = useState(rider?.city || 'Jaipur');
  const [vehicleType, setVehicleType] = useState<'bike' | 'scooter' | 'bicycle' | 'ev'>(
    rider?.vehicleType || 'bike'
  );
  const [vehicleNumber, setVehicleNumber] = useState(rider?.vehicleNumber || '');
  const [bankAccount, setBankAccount] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [upiId, setUpiId] = useState(rider?.payout?.upiId || '');
  const [docs, setDocs] = useState<Record<string, { url: string; expiryDate?: string }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [submittedMsg, setSubmittedMsg] = useState('');

  const handleFile = (docKey: string, file: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('File is too large (max 5 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setDocs((prev) => ({
        ...prev,
        [docKey]: { ...prev[docKey], url: String(reader.result || '') },
      }));
    };
    reader.readAsDataURL(file);
  };

  const requiredDocKeys: ReadonlyArray<string> =
    vehicleType === 'bicycle'
      ? ['id_proof', 'selfie']
      : ['id_proof', 'driving_licence', 'vehicle_rc', 'insurance', 'selfie'];

  const handleSubmit = async () => {
    setError('');
    const missing = requiredDocKeys.filter((k) => {
      const uploaded = docs[k];
      const existing = rider?.documents?.find((x) => x.type === k);
      const hasExisting = Boolean(existing && existing.status !== 'rejected');
      return !uploaded?.url && !hasExisting;
    });
    if (missing.length > 0) {
      setError(`Please upload all required documents: ${missing.map((m) => m.replace('_', ' ')).join(', ')}`);
      return;
    }

    setBusy(true);
    try {
      const documentsPayload = DOC_TYPES.flatMap((d) => {
        const uploaded = docs[d.key];
        const existing = rider?.documents?.find((x) => x.type === d.key);
        const url = uploaded?.url || existing?.url;
        if (!url) return [];
        return [{
          type: d.key,
          url,
          expiryDate: uploaded?.expiryDate || existing?.expiryDate,
        }];
      });

      await riderFetch('/v1/rider/onboarding', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          city: city.trim(),
          vehicleType,
          vehicleNumber: vehicleNumber.trim() || undefined,
          bankAccount: bankAccount.trim() || undefined,
          bankIfsc: bankIfsc.trim().toUpperCase() || undefined,
          upiId: upiId.trim() || undefined,
          documents: documentsPayload,
        }),
      });
      await refreshMe();
      setSubmittedMsg('KYC submitted! Your account is now under review.');
    } catch (err: any) {
      setError(err?.message || 'Failed to submit onboarding');
    } finally {
      setBusy(false);
    }
  };

  const steps = ['Personal', 'Vehicle', 'Payout', 'Documents', 'Review'];

  return (
    <div className="bg-surface rounded-2xl border border-border p-4 sm:p-6 space-y-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-text-primary">Rider KYC & Onboarding</h1>
          <p className="text-xs text-text-secondary">
            Current Status: <span className="font-bold uppercase">{rider?.status}</span>
          </p>
        </div>
        {['approved', 'active'].includes(rider?.status || '') && (
          <button
            type="button"
            onClick={() => router.push('/rider')}
            className="min-h-[44px] px-4 rounded-xl bg-primary text-white text-xs font-bold"
          >
            Go to Deliveries
          </button>
        )}
      </div>

      {/* Stepper */}
      <div className="grid grid-cols-5 gap-1">
        {steps.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`min-h-[40px] rounded-lg text-[11px] font-bold transition ${
              step === idx
                ? 'bg-primary text-white'
                : idx < step
                ? 'bg-emerald-100 text-primary'
                : 'bg-background text-text-secondary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-sm text-red-700 font-medium">
          {error}
        </div>
      )}
      {submittedMsg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-sm text-emerald-800 font-medium flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{submittedMsg}</span>
        </div>
      )}

      {step === 0 && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">City</label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Vehicle Type</label>
            <select
              value={vehicleType}
              onChange={(e) => setVehicleType(e.target.value as any)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-border bg-surface text-base sm:text-sm"
            >
              <option value="bike">Motorcycle</option>
              <option value="scooter">Scooter</option>
              <option value="ev">Electric Two-Wheeler</option>
              <option value="bicycle">Bicycle</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Vehicle Registration Number</label>
            <input
              type="text"
              value={vehicleNumber}
              onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
              placeholder="RJ14AB1234"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Bank Account Number</label>
            <input
              type="text"
              value={bankAccount}
              onChange={(e) => setBankAccount(e.target.value)}
              placeholder="Account number"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">IFSC Code</label>
            <input
              type="text"
              value={bankIfsc}
              onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
              placeholder="HDFC0001234"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">UPI ID (Optional)</label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="name@upi"
              className="w-full min-h-[44px] px-3 rounded-xl border border-border text-base sm:text-sm"
            />
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          {DOC_TYPES.map((d) => {
            const existing = rider?.documents?.find((x) => x.type === d.key);
            const hasNew = Boolean(docs[d.key]?.url);
            return (
              <div key={d.key} className="rounded-xl border border-border p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{d.label}</span>
                  <span className="text-xs font-bold uppercase text-text-secondary">
                    {hasNew ? 'Ready' : existing?.status || 'Pending'}
                  </span>
                </div>
                {existing?.status === 'rejected' && existing.rejectReason && (
                  <p className="text-xs text-red-600 flex items-center gap-1">
                    <ShieldAlert className="h-3.5 w-3.5" /> {existing.rejectReason}
                  </p>
                )}
                <label className="min-h-[44px] px-3 rounded-lg border border-dashed border-border flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer hover:bg-background">
                  <FileUp className="h-4 w-4 text-primary" />
                  <span>{hasNew ? 'Replace file' : 'Upload JPG/PNG/PDF (max 5MB)'}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => handleFile(d.key, e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            );
          })}
        </div>
      )}

      {step === 4 && (
        <div className="rounded-xl bg-background border border-border p-4 text-sm space-y-1.5">
          <p>
            <strong>Name:</strong> {name} ({city})
          </p>
          <p>
            <strong>Vehicle:</strong> {vehicleType.toUpperCase()} {vehicleNumber || ''}
          </p>
          <p>
            <strong>Payout:</strong> {upiId || (bankIfsc ? `IFSC ${bankIfsc}` : 'Provided')}
          </p>
        </div>
      )}

      <div className="flex justify-between gap-2 pt-2">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="min-h-[44px] px-4 rounded-xl border border-border text-sm font-semibold disabled:opacity-40"
        >
          Back
        </button>
        {step < 4 ? (
          <button
            type="button"
            onClick={() => setStep((s) => Math.min(4, s + 1))}
            className="min-h-[44px] px-6 rounded-xl bg-primary text-white text-sm font-bold"
          >
            Next
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={handleSubmit}
            className="min-h-[44px] px-6 rounded-xl bg-primary text-white text-sm font-bold"
          >
            {busy ? 'Submitting...' : 'Submit KYC'}
          </button>
        )}
      </div>
    </div>
  );
}
