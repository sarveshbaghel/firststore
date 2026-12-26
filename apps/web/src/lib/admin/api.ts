import { apiRequest, origin } from '@/lib/api-client';
const API_BASE = origin + '/v1';

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly fieldErrors?: { field: string; message: string }[];

  constructor(
    status: number,
    code: string,
    message: string,
    fieldErrors?: { field: string; message: string }[]
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }


  const res = await apiRequest(`${API_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/')) {
      window.location.href = '/admin/login';
    }
    if (res.status === 403 && typeof window !== 'undefined') {
      window.location.href = '/admin/403';
    }
    throw new ApiError(
      res.status,
      data.code || 'API_ERROR',
      data.message || 'Request failed',
      data.fieldErrors
    );
  }

  return data as T;
}
