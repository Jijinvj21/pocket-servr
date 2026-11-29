import { Platform } from 'react-native';
import { useSession } from './session';

export class ApiError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

/** Headers for every request (also used by images, video and audio players). */
export function authHeaders(): Record<string, string> {
  const { token } = useSession.getState();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    'ngrok-skip-browser-warning': '1',
    'X-PMS-Client': 'app',
    'X-PMS-Platform': Platform.OS,
  };
}

export const absUrl = (path: string) => `${useSession.getState().server}${path}`;

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(absUrl(`/api${path}`), {
      method: opts.method || 'GET',
      signal: opts.signal,
      headers: { ...authHeaders(), ...(opts.body ? { 'Content-Type': 'application/json' } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'network');
  }
  if (!res.ok) {
    let code = 'error';
    try { code = ((await res.json()) as { error?: string }).error || code; } catch {}
    if (res.status === 401 && path !== '/me' && useSession.getState().token) useSession.getState().signOut();
    throw new ApiError(res.status, code);
  }
  return (await res.json()) as T;
}

export const thumbSource = (f: { id: number; mtime: number }) => ({ uri: absUrl(`/api/files/${f.id}/thumb?v=${f.mtime}`), headers: authHeaders() });
const BROWSER_IMAGES = new Set(['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'heic', 'heif']);
export const imageSource = (f: { id: number; mtime: number; ext: string }) => ({
  uri: absUrl(BROWSER_IMAGES.has(f.ext) ? `/api/files/${f.id}/raw` : `/api/files/${f.id}/preview?v=${f.mtime}`),
  headers: authHeaders(),
});
export const rawUrl = (id: number) => absUrl(`/api/files/${id}/raw`);
