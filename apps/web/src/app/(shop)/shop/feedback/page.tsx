'use client';
import { apiRequest } from '@/lib/api-client';

import React, { useState } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import { API_BASE } from '@/lib/shop/customer-context';
import { CustomerShell } from '@/components/shop/CustomerShell';

export default function CustomerFeedbackPage() {
  const [rating, setRating] = useState(5);
  const [category, setCategory] = useState<'delivery' | 'products' | 'pricing' | 'app' | 'other'>('delivery');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot
  const [busy, setBusy] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (message.trim().length < 5) {
      setError('Please enter at least 5 characters.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest(`${API_BASE}/customer/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          category,
          message: message.trim(),
          website,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Unable to submit feedback');
      setSubmitted(true);
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit feedback');
    } finally {
      setBusy(false);
    }
  }

  return (
    <CustomerShell>
      <div className="max-w-lg mx-auto py-6">
        <div className="bg-surface rounded-2xl border border-border p-6 sm:p-8 shadow-sm space-y-5">
          <div>
            <h1 className="text-xl font-bold text-text-primary">Share Your Feedback</h1>
            <p className="text-sm text-text-secondary mt-1">
              Tell us how we can improve your FirstStore experience.
            </p>
          </div>

          {submitted ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center gap-3 text-emerald-900 text-sm font-semibold">
              <CheckCircle2 className="w-5 h-5 text-primary shrink-0" />
              <span>Thank you! Your feedback has been recorded.</span>
            </div>
          ) : null}

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700 font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Hidden honeypot field */}
            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            <div>
              <label className="block text-sm font-semibold text-text-primary mb-2">Rating</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRating(n)}
                    aria-label={`Rate ${n} stars`}
                    className={`h-10 w-10 rounded-xl border flex items-center justify-center transition-colors ${
                      n <= rating
                        ? 'bg-amber-50 border-accent text-accent'
                        : 'bg-background border-border text-text-secondary'
                    }`}
                  >
                    <Star className={`w-5 h-5 ${n <= rating ? 'fill-current' : ''}`} />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">Topic</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as any)}
                className="w-full min-h-[44px] rounded-xl border border-border bg-white px-3 text-sm"
              >
                <option value="delivery">Delivery speed &amp; rider</option>
                <option value="products">Product quality &amp; freshness</option>
                <option value="pricing">Pricing &amp; offers</option>
                <option value="app">App experience</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-text-primary mb-1.5">
                Comments
              </label>
              <textarea
                rows={4}
                required
                minLength={5}
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Share your thoughts..."
                className="w-full rounded-xl border border-border bg-white p-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-[44px] rounded-xl bg-primary hover:bg-primary-dark text-white text-sm font-bold disabled:opacity-60"
            >
              {busy ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </form>
        </div>
      </div>
    </CustomerShell>
  );
}
