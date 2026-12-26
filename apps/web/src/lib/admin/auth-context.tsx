'use client';

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { AdminRole } from '@firststore/shared';
import { apiFetch } from './api';

export interface AdminUserProfile {
  id: string;
  email: string;
  name: string;
  phone: string;
  role: AdminRole;
  assignedRegions: string[];
  mustChangePassword?: boolean;
}

interface AuthContextValue {
  user: AdminUserProfile | null;
  loading: boolean;
  setSession: (user: AdminUserProfile) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  setSession: () => {},
  logout: () => {},
});

const INACTIVITY_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes per PRD 11.3 & T-AD-10

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AdminUserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();

  const logout = useCallback(async () => {
    await apiFetch('/auth/logout', {method:'POST'});
    setUser(null);
    router.push('/admin/login');
  }, [router]);

  const setSession = useCallback((profile: AdminUserProfile) => {
    setUser(profile);
  }, []);

  useEffect(() => {
    apiFetch<{ user: AdminUserProfile }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => {
        if (pathname !== '/admin/login') router.replace('/admin/login');
      })
      .finally(() => setLoading(false));
  }, [pathname, router]);

  // 30-minute inactivity auto-logout (PRD 11.3)
  useEffect(() => {
    if (!user) return;
    let timer: ReturnType<typeof setTimeout>;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        logout();
      }, INACTIVITY_TIMEOUT_MS);
    };

    const events = ['mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer));
    resetTimer();

    return () => {
      clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [user, logout]);

  return (
    <AuthContext.Provider value={{ user, loading, setSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
