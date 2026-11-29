// The host phone's agent (agent/agent.js running in Termux on the host phone).
// The agent reports itself every 20 s; its files appear in the library as the "Host phone" root
// and are streamed through this server (direct play, thumbnails, ffmpeg via HTTP Range).
import crypto from 'node:crypto';
import http from 'node:http';
import { meta } from './db.js';
import { bus } from './bus.js';

export const AGENT_TOKEN = meta('agent_token', () => crypto.randomBytes(24).toString('base64url'));
export const agent = { online: false, sharing: false, ip: null, port: null, name: null, storage: null, lastSeen: 0 };

/** The host's Share switch: its phone's files are visible only while sharing is on. */
export function setSharing(on) {
  agent.sharing = !!on;
  console.log(`[agent] host sharing ${agent.sharing ? 'ON' : 'OFF'}`);
  bus.emit('agent');
}

export function heartbeat(ip, body) {
  const t = String(body?.token || '');
  if (t.length !== AGENT_TOKEN.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(AGENT_TOKEN))) return false;
  const port = Number(body.port) || 8777;
  const changed = !agent.online || agent.ip !== ip || agent.port !== port;
  Object.assign(agent, { online: true, ip, port, name: String(body.name || 'Host phone').slice(0, 40), storage: body.storage || null, lastSeen: Date.now() });
  if (changed) { console.log(`[agent] host phone "${agent.name}" online at ${ip}:${port}`); bus.emit('agent'); }
  return true;
}

setInterval(() => {
  if (agent.online && Date.now() - agent.lastSeen > 60_000) {
    agent.online = false;
    console.log('[agent] host phone offline');
    bus.emit('agent');
  }
}, 15_000).unref();

/** URL ffmpeg/ffprobe can read (supports Range, so seeking works over Wi-Fi). */
export const agentFileUrl = (rel) => `http://${agent.ip}:${agent.port}/file?t=${encodeURIComponent(AGENT_TOKEN)}&rel=${encodeURIComponent(rel)}`;

export function agentList() {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: agent.ip, port: agent.port, path: '/list', headers: { 'x-agent-token': AGENT_TOKEN }, timeout: 120_000 }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`agent list ${res.statusCode}`)); }
      let b = '';
      res.setEncoding('utf8');
      res.on('data', (d) => (b += d));
      res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { reject(e); } });
    });
    req.on('timeout', () => req.destroy(new Error('agent timeout')));
    req.on('error', reject);
  });
}

/** Stream a host-phone file to the client, passing Range through (video seeking, big downloads). */
export function proxyFile(rel, req, res, downloadName) {
  const up = http.get({ host: agent.ip, port: agent.port, path: `/file?rel=${encodeURIComponent(rel)}`,
    headers: { 'x-agent-token': AGENT_TOKEN, ...(req.headers.range ? { range: req.headers.range } : {}) } }, (u) => {
    const h = { 'cache-control': 'private, max-age=0' };
    for (const k of ['content-type', 'content-length', 'content-range', 'accept-ranges']) if (u.headers[k]) h[k] = u.headers[k];
    if (downloadName) h['content-disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(downloadName)}`;
    res.writeHead(u.statusCode, h);
    u.pipe(res);
  });
  up.on('error', () => { if (!res.headersSent) res.status(502).json({ error: 'host_offline' }); else res.destroy(); });
  res.on('close', () => up.destroy());
}
