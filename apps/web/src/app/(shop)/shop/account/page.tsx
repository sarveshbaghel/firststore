'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useState } from 'react';
import { formatINR } from '@firststore/shared';
import { Wallet, MapPin, Globe, LogOut, Trash2, Gift } from 'lucide-react';
import { API_BASE, useCustomer } from '@/lib/shop/customer-context';
import { CustomerShell } from '@/components/shop/CustomerShell';
import { OtpLoginModal } from '@/components/shop/OtpLoginModal';

export default function AccountPage() {
  const { customer, signedIn, lang, setLang, logout, showToast } = useCustomer();
  const [showLogin, setShowLogin] = useState(false);

  async function handleDeleteAccount() {
    if (!signedIn) return;
    if (!window.confirm('Are you sure you want to delete your account?')) return;
    const res = await apiRequest(`${API_BASE}/customer/delete-account`, {
      method: 'POST',
      headers: { },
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
      <div className="max-w-2xl mx-auto space-y-4">
        <div className="bg-primary-dark text-white p-5 sm:p-6 rounded-2xl">
          <h1 className="text-lg sm:text-xl font-bold">
            {customer ? customer.name : 'My Account'}
          </h1>
          <p className="text-xs text-emerald-100 mt-1">
            {customer ? `+91 ${customer.phone}` : 'Log in for faster checkout & order tracking'}
          </p>
        </div>

        <div className="space-y-3">
          {!customer && (
            <button
              onClick={() => setShowLogin(true)}
              className="w-full min-h-[44px] py-3 rounded-xl bg-primary text-white text-sm font-bold"
            >
              Login with Phone OTP
            </button>
          )}

          {customer && (
            <>
              <div className="bg-surface rounded-2xl border border-border p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Wallet className="w-5 h-5 text-primary" />
                  <div>
                    <div className="text-xs text-text-secondary">FirstStore Wallet</div>
                    <div className="text-base font-bold text-text-primary">
                      {formatINR(customer.walletBalance)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-surface rounded-2xl border border-border p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Gift className="w-5 h-5 text-primary" />
                  <div>
                    <div className="text-xs text-text-secondary">Refer & Earn</div>
                    <div className="text-sm font-mono font-bold text-text-primary">
                      {customer.referralCode || 'FIRST50'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(customer.referralCode || 'FIRST50');
                    showToast('Referral code copied');
                  }}
                  className="min-h-[44px] px-3 text-xs font-semibold text-primary"
                >
                  Copy
                </button>
              </div>

              <div className="bg-surface rounded-2xl border border-border p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold text-text-primary">
                  <MapPin className="w-4 h-4 text-primary" />
                  Saved Addresses ({customer.addresses?.length || 0})
                </div>
                {customer.addresses?.map((a, i) => (
                  <div key={i} className="text-xs text-text-secondary border-t border-border pt-2">
                    <strong className="uppercase text-text-primary">{a.label}:</strong> {a.house},{' '}
                    {a.street}, {a.city}
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="bg-surface rounded-2xl border border-border p-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <Globe className="w-5 h-5 text-primary" />
              <span className="text-sm font-medium text-text-primary">Language / भाषा</span>
            </div>
            <button
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-background border border-border text-text-primary text-xs font-bold"
            >
              {lang === 'en' ? 'English → हिंदी' : 'हिंदी → English'}
            </button>
          </div>

          {customer && (
            <div className="space-y-2 pt-2">
              <button
                onClick={logout}
                className="w-full min-h-[44px] py-3 rounded-xl border border-border bg-surface text-text-primary text-sm font-semibold flex items-center justify-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Log out
              </button>
              <button
                onClick={handleDeleteAccount}
                className="w-full min-h-[44px] py-3 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                Delete Account (DPDP)
              </button>
            </div>
          )}
        </div>
      </div>

      <OtpLoginModal open={showLogin} onClose={() => setShowLogin(false)} />
    </CustomerShell>
  );
}
