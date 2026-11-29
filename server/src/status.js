// Server status + WebSocket hub (/ws). Only approved devices may connect.
import fs from 'node:fs';
import os from 'node:os';
import { WebSocketServer } from 'ws';
import { config, VERSION } from './config.js';
import { SERVER_ID } from './db.js';
import { bus } from './bus.js';
import { deviceFromRequest, isPrivateIp, listDevices } from './auth.js';
import { libraryStats, scanState } from './library.js';
import { streamStats } from './stream.js';
import { run } from './media.js';
import { agent } from './remote.js';

const started = Date.now();
const sockets = new Map(); // deviceId -> Set<ws>
const hostBattery = new Map(); // deviceId -> { level, charging, at } reported by the host's browser

// Server battery: Android hides it from apps, so it is read through the Termux:API add-on
// (termux-battery-status). Polled at most once a minute and only while someone has the app open.
let serverBattery = null;
let batteryNextTry = 0;
async function pollBattery() {
  if (Date.now() < batteryNextTry) return;
  batteryNextTry = Date.now() + 60_000;
  // Call the Termux:API binary directly (the termux-battery-status wrapper script would leave it
  // running if we time out).
  const r = await run('/data/data/com.termux/files/usr/libexec/termux-api', ['BatteryStatus'], { timeout: 8000 });
  try {
    const b = JSON.parse(r.out);
    serverBattery = { level: b.percentage, charging: b.status === 'CHARGING' || b.status === 'FULL', plugged: b.plugged, temperature: b.temperature, at: Date.now() };
  } catch {
    serverBattery = null;          // Termux:API app not installed (yet): retry every 5 min
    batteryNextTry = Date.now() + 5 * 60_000;
  }
}

/** The device that created the PIN (host). Battery only matters - and is only shown - for phones. */
function hostInfo() {
  const owner = listDevices().find((d) => d.role === 'owner');
  if (!owner) return null;
  const mobile = owner.platform === 'android' || owner.platform === 'ios';
  return { id: owner.id, name: owner.name, platform: owner.platform, mobile, online: sockets.has(owner.id),
    battery: mobile ? hostBattery.get(owner.id) || null : null,
    agent: { online: agent.online, sharing: agent.sharing, phone: agent.name, storage: agent.online ? agent.storage : null } };
}

// Android blocks /proc/stat and the battery sysfs node for apps; CPU temperature is readable.
function cpuTemp() {
  let max = null;
  try {
    for (const z of fs.readdirSync('/sys/class/thermal')) {
      if (!z.startsWith('thermal_zone')) continue;
      const type = fs.readFileSync(`/sys/class/thermal/${z}/type`, 'utf8').trim();
      if (!/^cpu/.test(type)) continue;
      const t = Number(fs.readFileSync(`/sys/class/thermal/${z}/temp`, 'utf8')) / 1000;
      if (t > 0 && t < 150 && (max === null || t > max)) max = t;
    }
  } catch {}
  return max;
}

function storage() {
  const seen = new Set();
  return config.roots.flatMap((r) => {
    try {
      const s = fs.statfsSync(r.path);
      const total = s.blocks * s.bsize;
      const key = `${total}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ name: r.name, total, free: s.bavail * s.bsize }];
    } catch { return []; }
  });
}

export function status(ip) {
  return {
    server: { id: SERVER_ID, name: config.serverName, version: VERSION, ip, uptime: Date.now() - started },
    load: os.loadavg().map((x) => Math.round(x * 100) / 100),
    memory: { total: os.totalmem(), free: os.freemem() },
    temperature: cpuTemp(),
    battery: serverBattery,
    host: hostInfo(),
    storage: storage(),
    streams: streamStats(),
    scan: { ...scanState },
    library: libraryStats(),
    online: [...sockets.keys()],
  };
}

export function attachWebSocket(server, getIp) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'https://x');
    const device = deviceFromRequest(req);
    const scheme = req.socket.encrypted ? 'https' : 'http';
    const originOk = !req.headers.origin || req.headers.origin === `${scheme}://${req.headers.host}`;
    if (url.pathname !== '/ws' || !isPrivateIp(req.socket.remoteAddress) || !originOk || !device) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return socket.destroy();
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.device = device;
      if (!sockets.has(device.id)) sockets.set(device.id, new Set());
      sockets.get(device.id).add(ws);
      send(ws, 'hello', { device: { id: device.id, status: device.status, role: device.role } });
      if (device.status === 'approved') send(ws, 'status', status(getIp()));
      broadcast('presence', { online: [...sockets.keys()] });
      ws.isAlive = true;
      ws.on('pong', () => { ws.isAlive = true; });
      ws.on('message', (raw) => {
        let m;
        try { m = JSON.parse(raw); } catch { return; }
        // Only the host's own browser may report the host battery level.
        if (m?.type === 'battery' && ws.device.role === 'owner' && Number.isFinite(m.level)) {
          hostBattery.set(device.id, { level: Math.max(0, Math.min(100, Math.round(m.level))), charging: !!m.charging, at: Date.now() });
          broadcast('status', status(getIp()));
        }
      });
      ws.on('close', () => {
        const set = sockets.get(device.id);
        set?.delete(ws);
        if (set && !set.size) sockets.delete(device.id);
        broadcast('presence', { online: [...sockets.keys()] });
      });
    });
  });

  const send = (ws, type, data) => { if (ws.readyState === 1) ws.send(JSON.stringify({ type, data })); };
  const forEach = (fn) => { for (const set of sockets.values()) for (const ws of set) fn(ws); };
  function broadcast(type, data, filter = (ws) => ws.device.status === 'approved') { forEach((ws) => filter(ws) && send(ws, type, data)); }

  // Status every 5 s, only while someone is connected (no background work otherwise).
  setInterval(() => { if (sockets.size) { pollBattery(); broadcast('status', status(getIp())); } }, 5000).unref();
  pollBattery();
  // Heartbeat: drop dead connections (phones that went to sleep or were switched off).
  setInterval(() => forEach((ws) => {
    if (!ws.isAlive) return ws.terminate();
    ws.isAlive = false;
    ws.ping();
  }), 30_000).unref();

  bus.on('devices', (evt = {}) => {
    const devices = listDevices();
    broadcast('devices', devices, (ws) => ws.device.role === 'owner');
    // Tell pending/revoked devices about their new state directly.
    for (const [id, set] of sockets) {
      const revoked = (evt.revoked || []).includes(id);
      if (id === evt.approved || revoked) {
        for (const ws of set) {
          send(ws, 'device', { status: revoked ? 'revoked' : 'approved' });
          if (revoked) ws.close();
          else ws.device = { ...ws.device, status: 'approved' };
        }
      }
    }
  });
  bus.on('pairing', () => broadcast('pairing', {}, (ws) => ws.device.role === 'owner'));
  bus.on('library', () => broadcast('library', { scan: { ...scanState } }));
  bus.on('streams', () => broadcast('streams', streamStats()));
  return wss;
}
