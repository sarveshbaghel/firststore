export const origin = (process.env.NEXT_PUBLIC_API_ORIGIN || '').replace(/\/+(v1\/?)?$/, '');
export const API_BASE = origin + '/v1';

function csrfToken() {
  return document.cookie.match(/(?:^|; )(?:__Host-)?fs-csrf=([^;]+)/)?.[1];
}

let bootstrap: Promise<Response> | undefined;
async function send(url: string, init: RequestInit) {
  const headers = new Headers(init.headers);
  if (!/^(GET|HEAD|OPTIONS)$/i.test(init.method || 'GET')) {
    if (!csrfToken()) {
      bootstrap ??= fetch(API_BASE + '/csrf', { credentials: 'include' }).finally(() => { bootstrap = undefined; });
      await bootstrap;
    }
    headers.set('X-CSRF-Token', csrfToken() || '');
  }
  return fetch(url, { ...init, headers, credentials: 'include', cache: 'no-store' });
}

const refreshing = new Map<string, Promise<Response>>();
export async function apiRequest(url: string, init: RequestInit = {}): Promise<Response> {
  const response = await send(url, init);
  const path = url.slice(API_BASE.length);
  if (response.status !== 401 || !response.headers.has('X-Session-Refresh') || /\/auth\/(?!me|logout)/.test(path)) return response;
  const prefix = path.match(/^\/(partner|customer|rider)(?=\/)/)?.[0] || '';
  let pending = refreshing.get(prefix);
  if (!pending) {
    pending = send(API_BASE + prefix + '/auth/refresh', { method:'POST' })
      .finally(() => refreshing.delete(prefix));
    refreshing.set(prefix, pending);
  }
  return (await pending).ok ? send(url, init) : response;
}
