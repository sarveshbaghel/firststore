'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import { getApiUrl, RIDER_PING_QUEUE_KEY, RIDER_TOKEN_KEY, riderFetch } from './api';
import { signOutFirebase } from './firebase';

export interface RiderProfile {
  id: string;
  riderCode: string;
  name: string;
  phone: string;
  city: string;
  vehicleType: 'bike' | 'scooter' | 'bicycle' | 'ev';
  vehicleNumber?: string;
  status: string;
  statusReason?: string;
  isOnline: boolean;
  availability: string;
  onDeliveryOrderId: string | null;
  rating: number;
  deliveriesCount: number;
  acceptanceRate: number;
  cashHeld: number;
  codLimit: number;
  codWarnPercent: number;
  payout: { bankAccount?: string; bankIfsc?: string; upiId?: string };
  documents: { type: string; url?: string; status: string; rejectReason?: string; expiryDate?: string }[];
  todayStats: { earnings: number; deliveries: number };
}

export interface RiderOfferItem {
  offerId: string;
  orderId: string;
  orderNumber: string;
  storeName: string;
  storeAddress?: string;
  distanceToStoreKm: number;
  dropArea: string;
  itemCount: number;
  paymentMode: string;
  codAmount: number;
  payoutEstimate: number;
  expiresAt: string;
}

export interface ActiveDeliveryState {
  order: any;
  step: string;
  codAmountDue: number;
  handoverAttemptsRemaining: number;
  deliveryOtpAttemptsRemaining: number;
}

interface RiderContextValue {
  rider: RiderProfile | null;
  activeDelivery: ActiveDeliveryState | null;
  offers: RiderOfferItem[];
  loading: boolean;
  isOnlineNet: boolean;
  gpsStatus: 'good' | 'weak' | 'denied' | 'idle';
  lastPosition: { lat: number; lng: number; accuracy: number } | null;
  batteryPct: number | null;
  wakeLockActive: boolean;
  installPromptEvent: any | null;
  triggerInstall: () => Promise<void>;
  loginWithToken: (token: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  refreshActiveDelivery: () => Promise<void>;
  refreshOffers: () => Promise<void>;
  toggleOnline: (nextOnline: boolean, force?: boolean) => Promise<void>;
  acceptOffer: (orderId: string) => Promise<void>;
  declineOffer: (orderId: string, reason?: string) => Promise<void>;
  unlockAudio: () => void;
}

const RiderContext = createContext<RiderContextValue | null>(null);

function playOfferChime() {
  try {
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const beep = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.22, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    };
    beep(987.77, 0, 0.16);
    beep(1318.51, 0.18, 0.25);
  } catch {
    // ignore autoplay restriction
  }
}

export function RiderProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [activeDelivery, setActiveDelivery] = useState<ActiveDeliveryState | null>(null);
  const [offers, setOffers] = useState<RiderOfferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOnlineNet, setIsOnlineNet] = useState(true);
  const [gpsStatus, setGpsStatus] = useState<'good' | 'weak' | 'denied' | 'idle'>('idle');
  const [lastPosition, setLastPosition] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [batteryPct, setBatteryPct] = useState<number | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState<any | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const lastPingSentRef = useRef<number>(0);

  const unlockAudio = useCallback(() => {
    try {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') ctx.resume();
    } catch {
      // ignore
    }
  }, []);

  const refreshMe = useCallback(async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem(RIDER_TOKEN_KEY) : null;
    if (!token) {
      setRider(null);
      setLoading(false);
      return;
    }
    try {
      const data = await riderFetch<{ rider: RiderProfile }>('/v1/rider/me');
      setRider(data.rider);
    } catch {
      localStorage.removeItem(RIDER_TOKEN_KEY);
      setRider(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshActiveDelivery = useCallback(async () => {
    if (!localStorage.getItem(RIDER_TOKEN_KEY)) return;
    try {
      const data = await riderFetch<ActiveDeliveryState>('/v1/rider/active-delivery');
      setActiveDelivery(data.order ? data : null);
    } catch {
      // ignore transient
    }
  }, []);

  const refreshOffers = useCallback(async () => {
    if (!localStorage.getItem(RIDER_TOKEN_KEY)) return;
    try {
      const data = await riderFetch<{ items: RiderOfferItem[] }>('/v1/rider/offers');
      setOffers(data.items || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    if (!loading && !rider && !['/login', '/signup', '/status'].includes(pathname)) {
      router.replace('/login');
    }
  }, [loading, rider, pathname, router]);

  useEffect(() => {
    if (rider) {
      refreshActiveDelivery();
      refreshOffers();
    }
  }, [rider?.id, refreshActiveDelivery, refreshOffers]);

  // Register Service Worker & PWA install prompt
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const triggerInstall = useCallback(async () => {
    if (!installPromptEvent) return;
    installPromptEvent.prompt();
    await installPromptEvent.userChoice.catch(() => {});
    setInstallPromptEvent(null);
  }, [installPromptEvent]);

  // Battery API
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('getBattery' in navigator)) return;
    (navigator as any)
      .getBattery()
      .then((bat: any) => {
        setBatteryPct(Math.round(bat.level * 100));
        bat.addEventListener('levelchange', () => setBatteryPct(Math.round(bat.level * 100)));
      })
      .catch(() => {});
  }, []);

  // Network online/offline + queued GPS pings flush
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnlineNet(navigator.onLine);
    const flushPings = async () => {
      const raw = localStorage.getItem(RIDER_PING_QUEUE_KEY);
      if (!raw) return;
      const queue = JSON.parse(raw) as any[];
      if (!queue.length) return;
      localStorage.removeItem(RIDER_PING_QUEUE_KEY);
      const latest = queue[queue.length - 1];
      if (latest) {
        riderFetch('/v1/rider/location', { method: 'POST', body: JSON.stringify(latest) }).catch(() => {});
      }
    };
    const onOnline = () => {
      setIsOnlineNet(true);
      flushPings();
      refreshMe();
      refreshActiveDelivery();
      refreshOffers();
    };
    const onOffline = () => setIsOnlineNet(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refreshMe, refreshActiveDelivery, refreshOffers]);

  // GPS watchPosition while rider is online
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator) || !rider?.isOnline) {
      return;
    }
    const minIntervalMs = activeDelivery?.order ? 3000 : 5000;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, accuracy, heading, speed } = pos.coords;
        setLastPosition({ lat, lng, accuracy });
        setGpsStatus(accuracy <= 50 ? 'good' : 'weak');

        const now = Date.now();
        if (now - lastPingSentRef.current < minIntervalMs) return;
        lastPingSentRef.current = now;

        const payload = {
          lat,
          lng,
          accuracy,
          heading: heading ?? 0,
          speed: speed ?? 0,
          batteryPct: batteryPct ?? undefined,
          ts: now,
        };

        if (!navigator.onLine) {
          const queue = JSON.parse(localStorage.getItem(RIDER_PING_QUEUE_KEY) || '[]');
          queue.push(payload);
          localStorage.setItem(RIDER_PING_QUEUE_KEY, JSON.stringify(queue.slice(-10)));
          return;
        }
        riderFetch('/v1/rider/location', { method: 'POST', body: JSON.stringify(payload) }).catch(() => {});
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) setGpsStatus('denied');
        else setGpsStatus('weak');
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [rider?.isOnline, activeDelivery?.order, batteryPct]);

  // Screen Wake Lock during active delivery
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator) || !activeDelivery?.order) {
      setWakeLockActive(false);
      return;
    }
    let sentinel: any = null;
    (navigator as any).wakeLock
      .request('screen')
      .then((s: any) => {
        sentinel = s;
        setWakeLockActive(true);
      })
      .catch(() => setWakeLockActive(false));
    return () => {
      sentinel?.release?.().catch(() => {});
      setWakeLockActive(false);
    };
  }, [activeDelivery?.order]);

  // Socket.IO connection
  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem(RIDER_TOKEN_KEY) : null;
    if (!rider || !token) return;

    const socket = io(getApiUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join:rider', rider.id);
      refreshOffers();
      refreshActiveDelivery();
    });

    socket.on('order:offer', (offer: RiderOfferItem) => {
      setOffers((prev) => [offer, ...prev.filter((o) => o.orderId !== offer.orderId)]);
      playOfferChime();
      if ('vibrate' in navigator) navigator.vibrate([200, 100, 200]);
    });

    socket.on('order:offer_expired', ({ orderId }: { orderId: string }) => {
      setOffers((prev) => prev.filter((o) => o.orderId !== orderId));
    });

    socket.on('order:updated', () => {
      refreshActiveDelivery();
      refreshMe();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [rider?.id, refreshOffers, refreshActiveDelivery, refreshMe]);

  const loginWithToken = useCallback(
    async (token: string) => {
      localStorage.setItem(RIDER_TOKEN_KEY, token);
      await refreshMe();
    },
    [refreshMe]
  );

  const logout = useCallback(async () => {
    await signOutFirebase().catch(() => {});
    try {
      await riderFetch('/v1/rider/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    localStorage.removeItem(RIDER_TOKEN_KEY);
    setRider(null);
    setActiveDelivery(null);
    setOffers([]);
    router.replace('/login');
  }, [router]);

  const toggleOnline = useCallback(
    async (nextOnline: boolean, force = false) => {
      unlockAudio();
      let loc = lastPosition;
      if (nextOnline && !loc && 'geolocation' in navigator) {
        loc = await new Promise<{ lat: number; lng: number; accuracy: number } | null>((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (p) => {
              const fix = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
              setLastPosition(fix);
              setGpsStatus(fix.accuracy <= 50 ? 'good' : 'weak');
              resolve(fix);
            },
            () => {
              setGpsStatus('denied');
              resolve(null);
            },
            { enableHighAccuracy: true, timeout: 6000 }
          );
        });
      }
      await riderFetch('/v1/rider/availability', {
        method: 'POST',
        body: JSON.stringify({ online: nextOnline, force, location: loc || undefined }),
      });
      await refreshMe();
    },
    [lastPosition, refreshMe, unlockAudio]
  );

  const acceptOffer = useCallback(
    async (orderId: string) => {
      await riderFetch(`/v1/rider/orders/${orderId}/accept`, { method: 'POST' });
      setOffers((prev) => prev.filter((o) => o.orderId !== orderId));
      await Promise.all([refreshActiveDelivery(), refreshMe()]);
    },
    [refreshActiveDelivery, refreshMe]
  );

  const declineOffer = useCallback(
    async (orderId: string, reason?: string) => {
      await riderFetch(`/v1/rider/orders/${orderId}/decline`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setOffers((prev) => prev.filter((o) => o.orderId !== orderId));
    },
    []
  );

  return (
    <RiderContext.Provider
      value={{
        rider,
        activeDelivery,
        offers,
        loading,
        isOnlineNet,
        gpsStatus,
        lastPosition,
        batteryPct,
        wakeLockActive,
        installPromptEvent,
        triggerInstall,
        loginWithToken,
        logout,
        refreshMe,
        refreshActiveDelivery,
        refreshOffers,
        toggleOnline,
        acceptOffer,
        declineOffer,
        unlockAudio,
      }}
    >
      {children}
    </RiderContext.Provider>
  );
}

export function useRider() {
  const ctx = useContext(RiderContext);
  if (!ctx) throw new Error('useRider must be used inside RiderProvider');
  return ctx;
}
