'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { DICT, Lang } from './i18n';

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/v1';

export interface StoreInfo {
  id: string;
  name: string;
  code: string;
  city?: string;
  status: string;
  etaMins: number;
  minOrderValue: number;
  deliveryFee: number;
  freeDeliveryThreshold: number;
}

export interface CustomerProfile {
  id: string;
  name: string;
  phone: string;
  email?: string;
  walletBalance: number;
  referralCode?: string;
  language?: Lang;
  addresses: {
    _id?: string;
    label: 'home' | 'work' | 'other';
    house: string;
    street?: string;
    landmark?: string;
    city: string;
    lat: number;
    lng: number;
    isDefault: boolean;
  }[];
  notificationPrefs?: { offers: boolean; reminders: boolean };
}

export interface CartItem {
  productId: string;
  name: string;
  packSize: string;
  sellingPrice: number;
  mrp: number;
  image?: string;
  qty: number;
  maxQty?: number;
}

interface CustomerContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (typeof DICT)['en'] | (typeof DICT)['hi'];
  token: string | null;
  customer: CustomerProfile | null;
  setAuth: (token: string, customer: CustomerProfile) => void;
  logout: () => void;
  store: StoreInfo | null;
  serviceable: boolean;
  locationLabel: string;
  locating: boolean;
  locationError: string | null;
  checkServiceability: (lat: number, lng: number, label?: string) => Promise<void>;
  requestLiveLocation: () => Promise<boolean>;
  cart: CartItem[];
  addToCart: (item: Omit<CartItem, 'qty'>) => string | null;
  updateQty: (productId: string, delta: number) => string | null;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  isOnline: boolean;
  toast: string | null;
  showToast: (msg: string) => void;
}

const CustomerContext = createContext<CustomerContextValue | null>(null);

export function CustomerProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');
  const [token, setToken] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [store, setStore] = useState<StoreInfo | null>(null);
  const [serviceable, setServiceable] = useState(true);
  const [locationLabel, setLocationLabel] = useState('FirstStore Malviya Nagar');
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  }, []);

  const checkServiceability = useCallback(async (lat: number, lng: number, label?: string) => {
    try {
      const res = await fetch(`${API_BASE}/stores/serviceable?lat=${lat}&lng=${lng}`);
      const data = await res.json();
      setServiceable(Boolean(data.serviceable));
      if (data.serviceable && data.store) {
        setStore(data.store);
        setLocationLabel(label || data.store.name);
      } else if (label) {
        setLocationLabel(label);
      } else {
        setLocationLabel(`${lat.toFixed(4)}, ${lng.toFixed(4)}`);
      }
    } catch {
      // Keep existing store state if offline
    }
  }, []);

  const requestLiveLocation = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setLocationError('Geolocation is not supported by your browser.');
      return false;
    }

    setLocating(true);
    setLocationError(null);
    localStorage.setItem('fs_location_prompted', '1');

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          let label = `Live GPS (${latitude.toFixed(3)}, ${longitude.toFixed(3)})`;
          try {
            const geoRes = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&accept-language=en`
            );
            if (geoRes.ok) {
              const geo = await geoRes.json();
              const addr = geo.address || {};
              const area =
                addr.suburb || addr.neighbourhood || addr.road || addr.town || addr.village;
              const city = addr.city || addr.state_district || addr.state;
              if (area && city) label = `${area}, ${city}`;
              else if (city || area) label = city || area;
            }
          } catch {
            // Fallback to coordinates if reverse geocoding is unreachable
          }

          await checkServiceability(latitude, longitude, label);
          setLocating(false);
          showToast(`Location set: ${label}`);
          resolve(true);
        },
        (err) => {
          setLocating(false);
          const msg =
            err.code === err.PERMISSION_DENIED
              ? 'Location permission denied. Please select an area below.'
              : 'Unable to fetch live location. Please select an area below.';
          setLocationError(msg);
          resolve(false);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    });
  }, [checkServiceability, showToast]);

  useEffect(() => {
    const savedLang = (localStorage.getItem('fs_lang') as Lang) || 'en';
    setLangState(savedLang);

    const savedCart = localStorage.getItem('fs_cart');
    if (savedCart) {
      try {
        setCart(JSON.parse(savedCart));
      } catch {}
    }

    const savedToken = localStorage.getItem('fs_customer_token');
    if (savedToken) {
      setToken(savedToken);
      fetch(`${API_BASE}/customer/profile`, {
        headers: { Authorization: `Bearer ${savedToken}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.customer) setCustomer({ ...d.customer, id: d.customer._id || d.customer.id });
        })
        .catch(() => {});
    }

    // On first open, ask for live location permission; fallback to pilot store (PRD 12.4)
    if (!localStorage.getItem('fs_location_prompted') && 'geolocation' in navigator) {
      requestLiveLocation().then((ok) => {
        if (!ok) checkServiceability(26.8549, 75.8189, 'FirstStore Malviya Nagar');
      });
    } else {
      checkServiceability(26.8549, 75.8189, 'FirstStore Malviya Nagar');
    }

    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [checkServiceability]);

  const setLang = (l: Lang) => {
    setLangState(l);
    localStorage.setItem('fs_lang', l);
  };

  const setAuth = (newToken: string, profile: CustomerProfile) => {
    setToken(newToken);
    setCustomer(profile);
    localStorage.setItem('fs_customer_token', newToken);
  };

  const logout = () => {
    setToken(null);
    setCustomer(null);
    localStorage.removeItem('fs_customer_token');
  };

  const saveCart = (next: CartItem[]) => {
    setCart(next);
    localStorage.setItem('fs_cart', JSON.stringify(next));
  };

  const addToCart = (item: Omit<CartItem, 'qty'>): string | null => {
    const existing = cart.find((c) => c.productId === item.productId);
    const max = item.maxQty ?? 5;
    if (existing) {
      if (existing.qty >= max) {
        const msg = DICT[lang].maxQtyMsg;
        showToast(msg);
        return msg;
      }
      saveCart(cart.map((c) => (c.productId === item.productId ? { ...c, qty: c.qty + 1 } : c)));
    } else {
      saveCart([...cart, { ...item, qty: 1 }]);
    }
    return null;
  };

  const updateQty = (productId: string, delta: number): string | null => {
    const existing = cart.find((c) => c.productId === productId);
    if (!existing) return null;
    const nextQty = existing.qty + delta;
    if (nextQty <= 0) {
      saveCart(cart.filter((c) => c.productId !== productId));
      return null;
    }
    const max = existing.maxQty ?? 5;
    if (nextQty > max) {
      const msg = DICT[lang].maxQtyMsg;
      showToast(msg);
      return msg;
    }
    saveCart(cart.map((c) => (c.productId === productId ? { ...c, qty: nextQty } : c)));
    return null;
  };

  const removeFromCart = (productId: string) => {
    saveCart(cart.filter((c) => c.productId !== productId));
  };

  const clearCart = () => saveCart([]);

  return (
    <CustomerContext.Provider
      value={{
        lang,
        setLang,
        t: DICT[lang],
        token,
        customer,
        setAuth,
        logout,
        store,
        serviceable,
        locationLabel,
        locating,
        locationError,
        checkServiceability,
        requestLiveLocation,
        cart,
        addToCart,
        updateQty,
        removeFromCart,
        clearCart,
        isOnline,
        toast,
        showToast,
      }}
    >
      {children}
    </CustomerContext.Provider>
  );
}

export function useCustomer() {
  const ctx = useContext(CustomerContext);
  if (!ctx) throw new Error('useCustomer must be used inside CustomerProvider');
  return ctx;
}
