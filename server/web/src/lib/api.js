export class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

/** JSON fetch against the same origin. Session lives in an HttpOnly cookie (never in JS). */
export async function api(path, { method = "GET", body, signal, keepalive } = {}) {
  const res = await fetch("/api" + path, {
    method, signal, keepalive, credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    let code = "error";
    try { code = (await res.json()).error || code; } catch {}
    if (res.status === 401 && path !== "/me") dispatchEvent(new Event("pms:unpaired"));
    throw new ApiError(res.status, code);
  }
  return res.json();
}

export const thumbUrl = (f) => `/api/files/${f.id}/thumb?v=${f.mtime}`;
export const rawUrl = (f, download) => `/api/files/${f.id}/raw${download ? "?download=1" : ""}`;
const BROWSER_IMAGES = new Set(["jpg", "jpeg", "png", "gif", "webp", "avif"]);
export const imageUrl = (f) => (BROWSER_IMAGES.has(f.ext) ? rawUrl(f) : `/api/files/${f.id}/preview?v=${f.mtime}`);

/** Member: logs out this device. Host (owner): ends the session for everyone and deletes the PIN. */
export async function signOut(isOwner) {
  const msg = isOwner
    ? "End the session? Everyone is logged out and the PIN is deleted. You can create a new PIN on the front page."
    : "Log out of this device? You can log in again with the PIN.";
  if (!confirm(msg)) return;
  await api("/logout", { method: "POST" }).catch(() => {});
  location.hash = "#/";
  location.reload();
}
