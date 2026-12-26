import { apiRequest, origin } from '@/lib/api-client';
export const RIDER_PING_QUEUE_KEY = 'fs_rider_ping_queue';

export function getApiUrl() { return origin; }

export class ApiError extends Error {
  status: number;
  code?: string;
  data?: any;
  constructor(message: string, status: number, code?: string, data?: any) {
    super(message);
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export async function riderFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }


  const apiUrl = getApiUrl();
  let res: Response;
  try {
    res = await apiRequest(`${apiUrl}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(
      `Cannot reach API at ${apiUrl}. Check your internet connection.`,
      0,
      'NETWORK_ERROR'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== 'undefined' && !path.includes('/auth/') && !path.endsWith('/me')) {
    if (window.location.pathname !== '/rider/login') {
      window.location.href = '/rider/login';
    }
  }
  if (!res.ok) {
    throw new ApiError(data?.message || 'Request failed', res.status, data?.code, data);
  }
  return data as T;
}
