'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { io, Socket } from 'socket.io-client';
import {
  getApiUrl,
  PARTNER_QUEUE_KEY,
  PARTNER_STORE_KEY,
  PARTNER_TOKEN_KEY,
  partnerFetch,
} from './api';
import { signOutFirebase } from './firebase';

export type PartnerRole = 'owner' | 'store_manager' | 'picker';
export type StoreStatus = 'open' | 'closed' | 'busy';

export interface PartnerStore {
  _id: string;
  id?: string;
  code: string;
  name: string;
  city: string;
  status: StoreStatus;
  busyExtraMins?: number;
  address?: string;
}

export interface PartnerStaff {
  id: string;
  name: string;
  phone: string;
  role: PartnerRole;
  onDuty: boolean;
  franchiseId: string;
  stores: PartnerStore[];
}

export interface StoreSummary {
  todayCount: number;
  newOrders: number;
  inPacking: number;
  readyForPickup: number;
  delivered: number;
  cancelled: number;
  todayEarnings: number;
  lowStockCount: number;
}

interface QueuedRequest {
  id: string;
  path: string;
  method: string;
  body?: unknown;
  label: string;
}

interface PartnerContextValue {
  staff: PartnerStaff | null;
  activeStore: PartnerStore | null;
  activeStoreId: string;
  summary: StoreSummary | null;
  loading: boolean;
  isOnline: boolean;
  queuedCount: number;
  incomingOrder: any | null;
  alertSecondsLeft: number;
  orderRefreshTick: number;
  setActiveStoreId: (id: string) => void;
  loginWithToken: (token: string, staffData: PartnerStaff) => void;
  logout: () => void;
  refreshMe: () => Promise<void>;
  refreshSummary: () => Promise<void>;
  toggleShift: () => Promise<void>;
  updateStoreStatus: (status: StoreStatus, busyExtraMins?: number) => Promise<void>;
  dismissIncomingOrder: () => void;
  mutateWithOfflineQueue: (path: string, method: string, body: unknown, label: string) => Promise<any>;
  triggerOrderRefresh: () => void;
}

const PartnerContext = createContext<PartnerContextValue | null>(null);

function playAlertChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const playTone = (freq: number, start: number, dur: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
      gain.gain.setValueAtTime(0.18, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + dur);
    };
    playTone(880, 0, 0.18);
    playTone(1174.66, 0.2, 0.28);
  } catch {
    // Ignore audio errors if browser blocks autoplay
  }
}

export function PartnerProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [staff, setStaff] = useState<PartnerStaff | null>(null);
  const [activeStoreId, setActiveStoreIdState] = useState<string>('');
  const [summary, setSummary] = useState<StoreSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [queuedCount, setQueuedCount] = useState<number>(0);
  const [incomingOrder, setIncomingOrder] = useState<any | null>(null);
  const [alertSecondsLeft, setAlertSecondsLeft] = useState<number>(60);
  const [orderRefreshTick, setOrderRefreshTick] = useState<number>(0);

  const socketRef = useRef<Socket | null>(null);

  const triggerOrderRefresh = useCallback(() => {
    setOrderRefreshTick((t) => t + 1);
  }, []);

  const setActiveStoreId = useCallback((id: string) => {
    setActiveStoreIdState(id);
    if (typeof window !== 'undefined') {
      localStorage.setItem(PARTNER_STORE_KEY, id);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem(PARTNER_TOKEN_KEY) : null;
    if (!token) {
      setStaff(null);
      setLoading(false);
      return;
    }
    try {
      const data = await partnerFetch<{ staff: PartnerStaff }>('/v1/partner/me');
      setStaff(data.staff);
      const savedStore = localStorage.getItem(PARTNER_STORE_KEY);
      const validSaved = data.staff.stores.find((s) => (s._id || s.id) === savedStore);
      const fallback = data.staff.stores[0]?._id || data.staff.stores[0]?.id || '';
      setActiveStoreIdState(validSaved ? (validSaved._id || validSaved.id || '') : fallback);
    } catch {
      localStorage.removeItem(PARTNER_TOKEN_KEY);
      setStaff(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshSummary = useCallback(async () => {
    if (!activeStoreId) return;
    try {
      const data = await partnerFetch<{ store: PartnerStore; summary: StoreSummary }>(
        `/v1/partner/stores/${activeStoreId}/summary`
      );
      setSummary(data.summary);
      setStaff((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          stores: prev.stores.map((s) =>
            (s._id || s.id) === activeStoreId ? { ...s, ...data.store } : s
          ),
        };
      });
    } catch {
      // keep previous summary if offline
    }
  }, [activeStoreId]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  useEffect(() => {
    if (!loading && !staff && !['/login', '/signup', '/status'].includes(pathname)) {
      router.replace('/login');
    }
  }, [loading, staff, pathname, router]);

  useEffect(() => {
    if (activeStoreId && staff) {
      refreshSummary();
    }
  }, [activeStoreId, staff, orderRefreshTick, refreshSummary]);

  // 30s heartbeat
  useEffect(() => {
    if (!activeStoreId || !staff) return;
    const ping = () => {
      partnerFetch(`/v1/partner/stores/${activeStoreId}/heartbeat`, { method: 'POST' }).catch(() => {});
    };
    ping();
    const id = setInterval(ping, 30000);
    return () => clearInterval(id);
  }, [activeStoreId, staff]);

  // Socket.IO real-time listener
  useEffect(() => {
    if (!activeStoreId || !staff) return;
    const token = typeof window !== 'undefined' ? localStorage.getItem(PARTNER_TOKEN_KEY) : null;
    const socket = io(getApiUrl(), {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('join:store', activeStoreId);
    });

    socket.on('order:new', (payload: { order?: any }) => {
      if (payload?.order) {
        setIncomingOrder(payload.order);
        setAlertSecondsLeft(60);
        playAlertChime();
        triggerOrderRefresh();
      }
    });

    socket.on('order:updated', () => {
      triggerOrderRefresh();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [activeStoreId, staff, triggerOrderRefresh]);

  // 60s countdown for incoming order alert
  useEffect(() => {
    if (!incomingOrder) return;
    if (alertSecondsLeft <= 0) {
      setIncomingOrder(null);
      return;
    }
    const timer = setTimeout(() => setAlertSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [incomingOrder, alertSecondsLeft]);

  // Offline status & queue flushing
  const flushQueue = useCallback(async () => {
    if (typeof window === 'undefined') return;
    const raw = localStorage.getItem(PARTNER_QUEUE_KEY);
    if (!raw) {
      setQueuedCount(0);
      return;
    }
    const queue: QueuedRequest[] = JSON.parse(raw);
    if (!queue.length) {
      setQueuedCount(0);
      return;
    }
    const remaining: QueuedRequest[] = [];
    for (const item of queue) {
      try {
        await partnerFetch(item.path, {
          method: item.method,
          body: item.body !== undefined ? JSON.stringify(item.body) : undefined,
        });
      } catch {
        remaining.push(item);
      }
    }
    localStorage.setItem(PARTNER_QUEUE_KEY, JSON.stringify(remaining));
    setQueuedCount(remaining.length);
    if (remaining.length < queue.length) {
      triggerOrderRefresh();
    }
  }, [triggerOrderRefresh]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);
    const existing = JSON.parse(localStorage.getItem(PARTNER_QUEUE_KEY) || '[]');
    setQueuedCount(existing.length);

    const onOnline = () => {
      setIsOnline(true);
      flushQueue();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushQueue]);

  const mutateWithOfflineQueue = useCallback(
    async (path: string, method: string, body: unknown, label: string) => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const existing: QueuedRequest[] = JSON.parse(localStorage.getItem(PARTNER_QUEUE_KEY) || '[]');
        existing.push({ id: `${Date.now()}`, path, method, body, label });
        localStorage.setItem(PARTNER_QUEUE_KEY, JSON.stringify(existing));
        setQueuedCount(existing.length);
        return { queued: true };
      }
      return partnerFetch(path, {
        method,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    },
    []
  );

  const loginWithToken = useCallback((token: string, staffData: PartnerStaff) => {
    localStorage.setItem(PARTNER_TOKEN_KEY, token);
    setStaff(staffData);
    const firstId = staffData.stores[0]?._id || staffData.stores[0]?.id || '';
    setActiveStoreIdState(firstId);
    if (firstId) localStorage.setItem(PARTNER_STORE_KEY, firstId);
  }, []);

  const logout = useCallback(() => {
    signOutFirebase().catch(() => {});
    localStorage.removeItem(PARTNER_TOKEN_KEY);
    localStorage.removeItem(PARTNER_STORE_KEY);
    setStaff(null);
    setSummary(null);
    router.replace('/login');
  }, [router]);

  const toggleShift = useCallback(async () => {
    const res = await partnerFetch<{ onDuty: boolean }>('/v1/partner/shift', { method: 'POST' });
    setStaff((prev) => (prev ? { ...prev, onDuty: res.onDuty } : prev));
  }, []);

  const updateStoreStatus = useCallback(
    async (status: StoreStatus, busyExtraMins?: number) => {
      if (!activeStoreId) return;
      const res = await partnerFetch<{ store: PartnerStore }>(
        `/v1/partner/stores/${activeStoreId}/status`,
        {
          method: 'PATCH',
          body: JSON.stringify({ status, busyExtraMins }),
        }
      );
      setStaff((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          stores: prev.stores.map((s) =>
            (s._id || s.id) === activeStoreId ? { ...s, ...res.store } : s
          ),
        };
      });
    },
    [activeStoreId]
  );

  const activeStore =
    staff?.stores.find((s) => (s._id || s.id) === activeStoreId) || staff?.stores[0] || null;

  return (
    <PartnerContext.Provider
      value={{
        staff,
        activeStore,
        activeStoreId,
        summary,
        loading,
        isOnline,
        queuedCount,
        incomingOrder,
        alertSecondsLeft,
        orderRefreshTick,
        setActiveStoreId,
        loginWithToken,
        logout,
        refreshMe,
        refreshSummary,
        toggleShift,
        updateStoreStatus,
        dismissIncomingOrder: () => setIncomingOrder(null),
        mutateWithOfflineQueue,
        triggerOrderRefresh,
      }}
    >
      {children}
    </PartnerContext.Provider>
  );
}

export function usePartner() {
  const ctx = useContext(PartnerContext);
  if (!ctx) throw new Error('usePartner must be used inside PartnerProvider');
  return ctx;
}
