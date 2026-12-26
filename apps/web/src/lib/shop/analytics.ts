declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || '';

export function trackEvent(eventName: string, params?: Record<string, unknown>): void {
  if (typeof window === 'undefined' || !GA_ID || typeof window.gtag !== 'function') return;
  window.gtag('event', eventName, params || {});
}

export function trackSignUp(method: 'otp' | 'google' | 'email'): void {
  trackEvent('sign_up', { method });
}

export function trackBeginCheckout(value: number, itemCount: number): void {
  trackEvent('begin_checkout', {
    currency: 'INR',
    value,
    items_count: itemCount,
  });
}

export function trackPurchase(orderId: string, value: number, paymentMode: string): void {
  if (typeof window === 'undefined' || !orderId) return;
  const dedupeKey = `fs_ga_purchase_${orderId}`;
  if (sessionStorage.getItem(dedupeKey)) return;
  sessionStorage.setItem(dedupeKey, '1');
  trackEvent('purchase', {
    transaction_id: orderId,
    currency: 'INR',
    value,
    payment_type: paymentMode,
  });
}
