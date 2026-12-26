import { apiRequest, origin } from '@/lib/api-client';
export function getApiUrl() { return origin; }

export const API_URL = origin;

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
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }


  const apiUrl = getApiUrl();
  let res: Response;
  try {
    res = await apiRequest(`${apiUrl}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      `Cannot reach API at ${apiUrl}. Make sure the backend server is running and NEXT_PUBLIC_API_ORIGIN is set.`,
      0,
      'NETWORK_ERROR'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== 'undefined' && !path.includes('/auth/') && !path.endsWith('/me')) {
    if (window.location.pathname !== '/partner/login') {
      window.location.href = '/partner/login';
    }
  }
  if (!res.ok) {
    throw new ApiError(data?.message || 'Request failed', res.status, data?.code);
  }
  return data as T;
}
