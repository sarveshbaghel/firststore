'use client';

import React, { useState } from 'react';
import { formatINR } from '@firststore/shared';
import { Wallet, MapPin, Globe, LogOut, Trash2, Gift } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/customer-context';
import { CustomerShell } from '@/components/CustomerShell';
import { OtpLoginModal } from '@/components/OtpLoginModal';

export default function AccountPage() {
  const { customer, token, lang, setLang, logout, showToast } = useCustomer();
  const [showLogin, setShowLogin] = useState(false);

  async function handleDeleteAccount() {
    if (!token) return;
    if (!window.confirm('Are you sure you want to delete your account?')) return;
    const res = await fetch(`${API_BASE}/customer/delete-account`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.message || 'Cannot delete account');
    } else {
      showToast('Account anonymised');
      logout();
    }
  }

  return (
    <CustomerShell>
      <header className="bg-brand-900 text-white p-5 rounded-b-3xl">
        <h1 className="text-lg font-bold">
          {customer ? customer.name : 'My Account'}
        </h1>
        <p className="text-xs text-brand-300 mt-0.5">
          {customer ? `+91 ${customer.phone}` : 'Log in for faster checkout & order tracking'}
        </p>
      </header>

      <div className="p-4 space-y-3">
        {!customer && (
          <button
            onClick={() => setShowLogin(true)}
            className="w-full py-3 rounded-xl bg-brand-600 text-white text-sm font-bold"
          >
            Login with Phone OTP
          </button>
        )}

        {customer && (
          <>
            <div className="bg-white rounded-2xl border border-brand-200 p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Wallet className="w-5 h-5 text-brand-600" />
                <div>
                  <div className="text-xs text-brand-500">FirstStore Wallet</div>
                  <div className="text-base font-bold text-brand-900">
                    {formatINR(customer.walletBalance)}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-brand-200 p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Gift className="w-5 h-5 text-brand-600" />
                <div>
                  <div className="text-xs text-brand-500">Refer & Earn</div>
                  <div className="text-sm font-mono font-bold text-brand-900">
                    {customer.referralCode || 'FIRST50'}
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(customer.referralCode || 'FIRST50');
                  showToast('Referral code copied');
                }}
                className="text-xs font-semibold text-brand-600"
              >
                Copy
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-brand-200 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-brand-900">
                <MapPin className="w-4 h-4 text-brand-600" />
                Saved Addresses ({customer.addresses?.length || 0})
              </div>
              {customer.addresses?.map((a, i) => (
                <div key={i} className="text-xs text-brand-700 border-t border-brand-100 pt-2">
                  <strong className="uppercase">{a.label}:</strong> {a.house}, {a.street}, {a.city}
                </div>
              ))}
            </div>
          </>
        )}

        <div className="bg-white rounded-2xl border border-brand-200 p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-brand-600" />
            <span className="text-sm font-medium text-brand-900">Language / भाषा</span>
          </div>
          <button
            onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            className="px-3 py-1.5 rounded-lg bg-brand-100 text-brand-900 text-xs font-bold"
          >
            {lang === 'en' ? 'English → हिंदी' : 'हिंदी → English'}
          </button>
        </div>

        {customer && (
          <div className="space-y-2 pt-2">
            <button
              onClick={logout}
              className="w-full py-3 rounded-xl border border-brand-200 bg-white text-brand-800 text-sm font-semibold flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Log out
            </button>
            <button
              onClick={handleDeleteAccount}
              className="w-full py-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold flex items-center justify-center gap-2"
            >
              <Trash2 className="w-4 h-4" />
              Delete Account (DPDP)
            </button>
          </div>
        )}
      </div>

      <OtpLoginModal open={showLogin} onClose={() => setShowLogin(false)} />
    </CustomerShell>
  );
}
