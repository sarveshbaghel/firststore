export function getApiUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) return process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:5000`;
  }
  return 'http://localhost:5000';
}

export const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

export const PARTNER_TOKEN_KEY = 'fs_partner_token';
export const PARTNER_STORE_KEY = 'fs_partner_store_id';
export const PARTNER_QUEUE_KEY = 'fs_partner_offline_queue';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function partnerFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem(PARTNER_TOKEN_KEY) : null;
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const apiUrl = getApiUrl();
  let res: Response;
  try {
    res = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      `Cannot reach API at ${apiUrl}. Make sure the backend server is running and NEXT_PUBLIC_API_URL is set.`,
      0,
      'NETWORK_ERROR'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== 'undefined' && !path.includes('/auth/')) {
    localStorage.removeItem(PARTNER_TOKEN_KEY);
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }
  if (!res.ok) {
    throw new ApiError(data?.message || 'Request failed', res.status, data?.code);
  }
  return data as T;
}
