// Access control (Xender-style sessions).
//  - One shared access PIN chosen by the owner/host: the first visitor creates it on the front page and
//    becomes the owner; anyone who knows the PIN can then sign in their device.
//  - The PIN is stored only as an scrypt hash.
//  - Brute-force protection (the app is reachable through ngrok): 8 failed tries per client IP per
//    10 min, and a global 15 min lock after 30 failures in 10 min across all clients.
//  - Each device gets a 256-bit random token in an HttpOnly/Secure/SameSite=Strict cookie; only its
//    SHA-256 is stored. The owner can remove devices, change the PIN and sign everyone else out.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';
import { bus } from './bus.js';

const COOKIE = 'pms_token';
const MIN_PIN = 6;
const MAX_PIN = 32;
const scrypt = promisify(crypto.scrypt);

const q = {
  byHash: db.prepare('SELECT * FROM devices WHERE token_hash = ?'),
  byId: db.prepare('SELECT * FROM devices WHERE id = ?'),
  all: db.prepare('SELECT * FROM devices ORDER BY created_at'),
  owner: db.prepare("SELECT id FROM devices WHERE role = 'owner' LIMIT 1"),
  insert: db.prepare(`INSERT INTO devices (id, name, platform, role, status, token_hash, created_at, last_seen, last_ip, user_agent)
    VALUES (?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?)`),
  seen: db.prepare('UPDATE devices SET last_seen = ?, last_ip = ? WHERE id = ?'),
  approve: db.prepare("UPDATE devices SET status = 'approved' WHERE id = ? AND role <> 'owner'"),
  remove: db.prepare("DELETE FROM devices WHERE id = ? AND role <> 'owner'"),
  removeSelf: db.prepare('DELETE FROM devices WHERE id = ?'),
  others: db.prepare('SELECT id FROM devices WHERE id <> ?'),
  removeOthers: db.prepare('DELETE FROM devices WHERE id <> ?'),
  removeAll: db.prepare('DELETE FROM devices'),
  clearPin: db.prepare("DELETE FROM meta WHERE key = 'access_pin'"),
  getPin: db.prepare("SELECT value FROM meta WHERE key = 'access_pin'"),
  putPin: db.prepare("INSERT INTO meta (key, value) VALUES ('access_pin', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value"),
};

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

// ---- network ------------------------------------------------------------------------

export function isPrivateIp(ip = '') {
  const a = ip.replace(/^::ffff:/, '');
  return /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.)/.test(a)
    || a === '::1' || /^f[cd][0-9a-f]{2}:/i.test(a) || /^fe80:/i.test(a);
}

/** Direct connections must come from the LAN. The ngrok agent runs on this phone, so tunnel
 *  traffic arrives from loopback and is then protected by the PIN + device tokens. */
export function lanOnly(req, res, next) {
  if (isPrivateIp(req.socket.remoteAddress)) return next();
  res.status(403).json({ error: 'lan_only' });
}

/** Real client IP. X-Forwarded-For is trusted only from the local ngrok agent (rightmost entry). */
export function clientIp(req) {
  const sock = (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  const xff = req.headers['x-forwarded-for'];
  if (xff && (sock === '127.0.0.1' || sock === '::1')) return String(xff).split(',').pop().trim();
  return sock;
}

// ---- PIN ------------------------------------------------------------------------------

export const pinIsSet = () => !!q.getPin.get();
export const hasOwner = () => !!q.owner.get();
export const validPin = (p) => typeof p === 'string' && p.length >= MIN_PIN && p.length <= MAX_PIN && !/[\x00-\x1f]/.test(p);

async function hashPin(pin) {
  const salt = crypto.randomBytes(16);
  const h = await scrypt(pin, salt, 32);
  return `${salt.toString('hex')}:${h.toString('hex')}`;
}
async function pinMatches(pin) {
  const row = q.getPin.get();
  if (!row) return false;
  const [salt, hash] = row.value.split(':');
  const got = await scrypt(pin, Buffer.from(salt, 'hex'), 32);
  return crypto.timingSafeEqual(got, Buffer.from(hash, 'hex'));
}
export async function setPin(pin) { q.putPin.run(await hashPin(pin)); }

const WINDOW = 10 * 60_000;
const tries = new Map();
let globalFails = [];
let lockedUntil = 0;
function blocked(ip) {
  const now = Date.now();
  if (lockedUntil > now) return 'locked';
  const list = (tries.get(ip) || []).filter((t) => now - t < WINDOW);
  tries.set(ip, list);
  return list.length >= 8 ? 'too_many_attempts' : null;
}
function failed(ip) {
  const now = Date.now();
  tries.get(ip).push(now);
  globalFails = globalFails.filter((t) => now - t < WINDOW);
  globalFails.push(now);
  if (globalFails.length >= 30) { lockedUntil = now + 15 * 60_000; globalFails = []; console.warn('[auth] too many wrong PINs: logins locked for 15 min'); }
}
setInterval(() => { const now = Date.now(); for (const [ip, l] of tries) if (!l.some((t) => now - t < WINDOW)) tries.delete(ip); }, WINDOW).unref();

// ---- cookies & devices -------------------------------------------------------------------

function readToken(req) {
  // Native apps send a bearer token (kept in the phone's secure storage); browsers use the cookie.
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) return auth.slice(7).trim();
  for (const part of (req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}
// Secure only over HTTPS: on the plain-HTTP LAN address a Secure cookie would never be stored.
const secureFlag = (req) => (req.socket.encrypted ? '; Secure' : '');
const setCookie = (req, res, token) => res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly${secureFlag(req)}; SameSite=Strict; Max-Age=${400 * 86400}`);
const clearCookie = (req, res) => res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly${secureFlag(req)}; SameSite=Strict; Max-Age=0`);

export function deviceFromRequest(req) {
  const token = readToken(req);
  return token ? q.byHash.get(sha256(token)) || null : null;
}

export const publicDevice = (d) => ({
  id: d.id, name: d.name, platform: d.platform, role: d.role, status: d.status,
  createdAt: d.created_at, lastSeen: d.last_seen, lastIp: d.last_ip,
});

function platformOf(ua = '') {
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Windows/.test(ua)) return 'windows';
  if (/Macintosh/.test(ua)) return 'mac';
  if (/Linux/.test(ua)) return 'linux';
  return 'other';
}

const lastSeenWrite = new Map();
function touch(device, ip) {
  const now = Date.now();
  if (now - (lastSeenWrite.get(device.id) || 0) < 60_000) return;
  lastSeenWrite.set(device.id, now);
  q.seen.run(now, ip, device.id);
}

function signIn(req, res, role) {
  const token = crypto.randomBytes(32).toString('base64url');
  const id = crypto.randomUUID();
  const ua = String(req.headers['user-agent'] || '').slice(0, 300);
  const name = String(req.body?.name || '').trim().slice(0, 40) || 'Device';
  const told = String(req.headers['x-pms-platform'] || ''); // native apps say what they are (their UA is just okhttp/CFNetwork)
  q.insert.run(id, name, ['android', 'ios'].includes(told) ? told : platformOf(ua), role, sha256(token), Date.now(), Date.now(), clientIp(req), ua);
  setCookie(req, res, token);
  bus.emit('devices');
  const app = req.headers['x-pms-client'] === 'app'; // only native apps get the token in the body
  res.json({ device: publicDevice(q.byId.get(id)), ...(app ? { token } : {}) });
}

/** Middleware: signed-in device required. Sets req.device. */
export function requireDevice(req, res, next) {
  const d = deviceFromRequest(req);
  if (!d) return res.status(401).json({ error: 'unpaired' });
  if (d.status !== 'approved') return res.status(403).json({ error: 'pending' });
  touch(d, clientIp(req));
  req.device = d;
  next();
}

export function requireOwner(req, res, next) {
  if (req.device?.role !== 'owner') return res.status(403).json({ error: 'owner_only' });
  next();
}

/** Mutating requests must come from our own pages (defence in depth on top of SameSite). */
export function sameOrigin(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD') return next();
  const origin = req.headers.origin;
  const own = `${req.socket.encrypted ? 'https' : 'http'}://${req.headers.host}`;
  if (origin && origin !== own) return res.status(403).json({ error: 'bad_origin' });
  next();
}

// ---- routes --------------------------------------------------------------------------------

/** First visit: create the access PIN and become the owner. */
export async function setup(req, res) {
  if (pinIsSet() || hasOwner()) return res.status(409).json({ error: 'already_set_up' });
  const pin = req.body?.pin;
  if (!validPin(pin)) return res.status(400).json({ error: 'pin_too_short' });
  await setPin(pin);
  bus.emit('session', 'started'); // fresh, empty share
  console.log('[auth] access PIN created, owner signed in');
  signIn(req, res, 'owner');
}

/** Sign in a device with the shared access PIN. */
export async function login(req, res) {
  const ip = clientIp(req);
  const block = blocked(ip);
  if (block) return res.status(429).json({ error: block });
  if (!pinIsSet()) return res.status(409).json({ error: 'no_pin' });
  const pin = String(req.body?.pin || '');
  if (!(pin.length <= MAX_PIN && await pinMatches(pin))) {
    failed(ip);
    return res.status(400).json({ error: 'wrong_pin' });
  }
  signIn(req, res, hasOwner() ? 'member' : 'owner');
}

// ---- QR join (like Xender): a random join code, separate from the PIN, rotated every 10 min ----
const INVITE_TTL = 10 * 60_000;
let invite = null;
export function currentInvite() {
  if (!invite || Date.now() > invite.expiresAt) invite = { code: crypto.randomBytes(18).toString('base64url'), expiresAt: Date.now() + INVITE_TTL };
  return invite;
}
const resetInvite = () => { invite = null; };

/** Join by scanning the host's QR code (no PIN typing). Same rate limits as the PIN. */
export function joinWithCode(req, res) {
  const ip = clientIp(req);
  const block = blocked(ip);
  if (block) return res.status(429).json({ error: block });
  if (!pinIsSet() || !hasOwner()) return res.status(409).json({ error: 'no_pin' });
  const code = String(req.body?.code || '');
  const cur = currentInvite();
  const ok = code.length === cur.code.length && crypto.timingSafeEqual(Buffer.from(code), Buffer.from(cur.code));
  if (!ok) { failed(ip); return res.status(400).json({ error: 'bad_code' }); }
  signIn(req, res, 'member');
}

/** Owner: change the PIN, optionally signing out every other device. */
export async function changePin(req, res) {
  const pin = req.body?.pin;
  if (!validPin(pin)) return res.status(400).json({ error: 'pin_too_short' });
  await setPin(pin);
  let removed = [];
  if (req.body?.signOutOthers) {
    removed = q.others.all(req.device.id).map((d) => d.id);
    q.removeOthers.run(req.device.id);
  }
  bus.emit('devices', { revoked: removed });
  res.json({ ok: true, signedOut: removed.length });
}

export function me(req, res) {
  const d = deviceFromRequest(req);
  if (!d) return res.status(401).json({ error: 'unpaired' });
  res.json({ device: publicDevice(d) });
}

/** Member: signs out this device only. Owner (host): ends the session like Xender - every device is
 *  signed out and the PIN is deleted, so the front page asks the next visitor to create a new PIN. */
export function logout(req, res) {
  const d = deviceFromRequest(req);
  const ended = d?.role === 'owner';
  let revoked = [];
  if (ended) {
    revoked = q.others.all(d.id).map((x) => x.id);
    q.removeAll.run();
    q.clearPin.run();
    resetInvite(); // old QR codes stop working with the session
    console.log(`[auth] host ended the session: ${revoked.length} other device(s) signed out, PIN cleared`);
    bus.emit('session', 'ended'); // shared copies are deleted
  } else if (d) q.removeSelf.run(d.id);
  clearCookie(req, res);
  bus.emit('devices', { revoked });
  res.json({ ok: true, ended });
}

export const listDevices = () => q.all.all().map(publicDevice);
export function approveDevice(id) { const r = q.approve.run(id); bus.emit('devices', { approved: id }); return r.changes > 0; }
export function revokeDevice(id) { const r = q.remove.run(id); bus.emit('devices', { revoked: [id] }); return r.changes > 0; }
