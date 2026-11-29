import { useSession } from './session';

export class ApiError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

const conn = () => {
  const h = useSession.getState().host;
  if (!h) throw new ApiError(0, 'not_connected');
  return h;
};
const enc = encodeURIComponent;

/** URLs on the host phone (the session key travels in the query, so players and images just work). */
export const fileUrl = (id: string, download = false) => { const h = conn(); return `${h.base}/file?t=${enc(h.key)}&rel=${enc(id)}${download ? '&dl=1' : ''}`; };
export const thumbUrl = (id: string, size = 480) => { const h = conn(); return `${h.base}/thumb?t=${enc(h.key)}&size=${size}&rel=${enc(id)}`; };

/** GET JSON from a host (the connected one, or an explicit base/key while joining). */
export async function hostJson<T>(path: string, at?: { base: string; key: string }, timeoutMs = 15000): Promise<T> {
  const h = at ?? conn();
  const sep = path.includes('?') ? '&' : '?';
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(`${h.base}${path}${sep}t=${enc(h.key)}`, { signal: ac.signal });
  } catch {
    throw new ApiError(0, 'network');
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) throw new ApiError(res.status, res.status === 403 ? 'bad_key' : 'error');
  return (await res.json()) as T;
}
