const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/v1';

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

export function getAccessToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('fs_admin_access_token');
}

export function setAccessToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (token) {
    localStorage.setItem('fs_admin_access_token', token);
  } else {
    localStorage.removeItem('fs_admin_access_token');
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getAccessToken();
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/')) {
      setAccessToken(null);
      window.location.href = '/login';
    }
    if (res.status === 403 && typeof window !== 'undefined') {
      window.location.href = '/403';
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
