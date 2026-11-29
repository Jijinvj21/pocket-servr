// Pocket Media Server - entry point.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import express from 'express';
import QRCode from 'qrcode';
import { config, DATA_DIR, WEB_DIST, VERSION } from './config.js';
import { db, SERVER_ID } from './db.js';
import { bus } from './bus.js';
import * as auth from './auth.js';
import { caFingerprint, caPem, ensureCerts, lanIp } from './certs.js';
import { folder, listFiles, publicFile, resolveFile, scan, sidecarSubtitles, validDir } from './library.js';
import { isTextSub, preview, probe, subtitleVtt, thumbnail } from './media.js';
import { closeAllSessions, closeSession, getSession, hlsVtt, masterPlaylist, openSession, playbackPlan, playlist, segment, served, shutdownStreams, subtitlePlaylist } from './stream.js';
import { attachWebSocket, status } from './status.js';
import { agent, AGENT_TOKEN, heartbeat, proxyFile, setSharing } from './remote.js';
import { onboardingPage } from './onboarding.js';

let certs = await ensureCerts();
let ip = certs.ip;
const appUrl = () => `https://${ip}:${config.httpsPort}/`;
const onboardingUrl = () => `http://${ip}:${config.httpPort}/`; // full app on the LAN (plain HTTP)

// ---- HTTPS app ----------------------------------------------------------------------

const app = express();
app.disable('x-powered-by');
app.set('etag', false);
app.use(auth.lanOnly);
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; " +
    "script-src 'self'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  next();
});
app.use(express.json({ limit: '16kb' }));
app.use('/api', auth.sameOrigin);

// Internal caches live under ~/.cache and ~/.local; send() refuses dot-dirs unless allowed.
const INTERNAL = { dotfiles: 'allow' };
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const fileOr404 = (req, res) => {
  const r = resolveFile(req.params.id);
  if (!r) res.status(404).json({ error: 'not_found' });
  return r;
};

// public
app.get('/api/server', (req, res) => res.json({ id: SERVER_ID, name: config.serverName, version: VERSION,
  pinSet: auth.pinIsSet(), needsSetup: !auth.pinIsSet() && !auth.hasOwner() }));
app.get('/api/me', auth.me);
app.post('/api/setup', wrap(auth.setup));
app.post('/api/pair', wrap(auth.login));
app.post('/api/join', auth.joinWithCode); // QR code join
app.post('/api/logout', auth.logout);
app.get('/ca.crt', sendCa);

// approved devices
const api = express.Router();
api.use(auth.requireDevice);

api.get('/status', (req, res) => res.json(status(ip)));

api.get('/files', (req, res) => res.json(listFiles({
  kind: req.query.kind, search: String(req.query.q || '').slice(0, 100), sort: req.query.sort,
  limit: req.query.limit, offset: req.query.offset,
})));

api.get('/folders', (req, res) => {
  const root = Number(req.query.root ?? 0);
  const rel = String(req.query.path || '');
  if (!validDir(root, rel)) return res.status(404).json({ error: 'not_found' });
  res.json(folder(root, rel));
});

api.get('/files/:id', wrap(async (req, res) => {
  const r = fileOr404(req, res);
  if (!r) return;
  let info = null;
  if (['video', 'audio', 'image'].includes(r.file.kind)) { try { info = await probe(r.file, r.abs); } catch {} }
  res.json({ file: publicFile(r.file), info });
}));

const markOpened = db.prepare(`INSERT INTO activity (device_id, file_id, opened_at) VALUES (?, ?, ?)
  ON CONFLICT (device_id, file_id) DO UPDATE SET opened_at = excluded.opened_at`);

api.get('/files/:id/raw', (req, res, next) => {
  const r = fileOr404(req, res);
  if (!r) return;
  const range = req.headers.range;
  if (!range || /^bytes=0-/.test(range)) markOpened.run(req.device.id, r.file.id, Date.now());
  if (r.remote) return proxyFile(r.file.rel, req, res, req.query.download ? r.file.name : null);
  if (req.query.download) res.attachment(r.file.name);
  res.sendFile(r.abs, { dotfiles: 'allow', headers: { 'Cache-Control': 'private, max-age=0' } }, (e) => e && !res.headersSent && next(e));
});

// Generated in memory (nothing stored on the server); the browser may keep it for a week.
const sendJpeg = (res, buf) => (buf ? res.type('image/jpeg').set('Cache-Control', 'private, max-age=604800').send(buf) : res.status(404).end());
api.get('/files/:id/thumb', wrap(async (req, res) => { const r = fileOr404(req, res); if (r) sendJpeg(res, await thumbnail(r.file, r.abs)); }));
api.get('/files/:id/preview', wrap(async (req, res) => { const r = fileOr404(req, res); if (r) sendJpeg(res, await preview(r.file, r.abs)); }));

const markPlayed = db.prepare(`INSERT INTO activity (device_id, file_id, opened_at, played_at, position, duration) VALUES (?, ?, ?, ?, ?, ?)
  ON CONFLICT (device_id, file_id) DO UPDATE SET played_at = excluded.played_at, position = excluded.position, duration = excluded.duration`);
const getActivity = db.prepare('SELECT position, duration FROM activity WHERE device_id = ? AND file_id = ?');

api.post('/files/:id/play', wrap(async (req, res) => {
  const r = fileOr404(req, res);
  if (!r) return;
  if (!['video', 'audio'].includes(r.file.kind)) return res.status(400).json({ error: 'not_playable' });
  const caps = req.body?.caps || {};
  const plan = await playbackPlan(r.file, r.abs, caps);
  markOpened.run(req.device.id, r.file.id, Date.now());
  const subtitles = [
    ...plan.info.subtitles.filter((s) => isTextSub(s.codec)).map((s) => ({
      id: String(s.index), lang: s.lang, label: s.title || s.lang || `Track ${s.index}`, default: s.default || s.forced })),
    ...sidecarSubtitles(r.file).map((f) => ({ id: `s${f.id}`, lang: '', label: f.name, default: false })),
  ].map((s) => ({ ...s, url: `/api/files/${r.file.id}/subtitles/${s.id}.vtt` }));
  const prev = getActivity.get(req.device.id, r.file.id);
  const base = { mode: plan.mode, duration: plan.info.duration, subtitles, resume: prev?.position > 5 ? prev.position : 0,
    audio: plan.audio && { codec: plan.audio.codec, lang: plan.audio.lang } };
  if (plan.mode === 'direct') return res.json({ ...base, url: `/api/files/${r.file.id}/raw` });
  const s = await openSession(r.file, r.abs, plan, req.device.id);
  s.subtitles = subtitles; // for master.m3u8 / sub-*.m3u8
  res.json({ ...base, session: s.id, url: `/api/hls/${s.id}/index.m3u8`, masterUrl: `/api/hls/${s.id}/master.m3u8`,
    encoder: s.mode === 'transcode' && !s.audioOnly ? s.encoder : null });
}));

api.get('/files/:id/subtitles/:sub.vtt', wrap(async (req, res) => {
  const r = fileOr404(req, res);
  if (!r) return;
  const sub = req.params.sub;
  let text;
  res.type('text/vtt').set('Cache-Control', 'private, max-age=86400');
  if (/^s\d+$/.test(sub)) {
    const side = sidecarSubtitles(r.file).find((f) => `s${f.id}` === sub);
    const sr = side && resolveFile(side.id);
    if (!sr) return res.status(404).end();
    if (sr.file.ext === 'vtt' && !sr.remote) return res.sendFile(sr.abs, INTERNAL);
    text = await subtitleVtt(sr.file, sr.abs, null);
  } else if (/^\d+$/.test(sub)) {
    const info = await probe(r.file, r.abs);
    if (!info.subtitles.some((s) => s.index === Number(sub) && isTextSub(s.codec))) return res.status(404).end();
    text = await subtitleVtt(r.file, r.abs, Number(sub));
  } else return res.status(404).end();
  res.send(req.query.hls ? hlsVtt(text) : text);
}));

api.post('/files/:id/progress', (req, res) => {
  const r = resolveFile(req.params.id);
  if (!r) return res.status(404).end();
  const position = Math.max(0, Number(req.body?.position) || 0);
  const duration = Math.max(0, Number(req.body?.duration) || 0);
  markPlayed.run(req.device.id, r.file.id, Date.now(), Date.now(), position, duration);
  res.json({ ok: true });
});

const recentOpened = db.prepare(`SELECT f.*, a.opened_at, a.position, a.duration FROM activity a JOIN files f ON f.id = a.file_id
  WHERE a.device_id = ? ORDER BY a.opened_at DESC LIMIT ?`);
const recentPlayed = db.prepare(`SELECT f.*, a.played_at, a.position, a.duration FROM activity a JOIN files f ON f.id = a.file_id
  WHERE a.device_id = ? AND a.played_at IS NOT NULL AND f.kind = 'video' ORDER BY a.played_at DESC LIMIT ?`);
api.get('/recent', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 50);
  const rows = req.query.type === 'played' ? recentPlayed.all(req.device.id, limit) : recentOpened.all(req.device.id, limit);
  res.json({ items: rows.map((f) => ({ ...publicFile(f), position: f.position, duration: f.duration, at: f.played_at || f.opened_at })) });
});

api.get('/hls/:sid/index.m3u8', (req, res) => {
  const s = getSession(req.params.sid);
  if (!s) return res.status(404).end();
  s.lastAccess = Date.now();
  res.type('application/vnd.apple.mpegurl').set('Cache-Control', 'no-store').send(playlist(s));
});
api.get('/hls/:sid/master.m3u8', (req, res) => {
  const s = getSession(req.params.sid);
  if (!s) return res.status(404).end();
  s.lastAccess = Date.now();
  res.type('application/vnd.apple.mpegurl').set('Cache-Control', 'no-store').send(masterPlaylist(s, s.subtitles || []));
});
api.get('/hls/:sid/sub-:subId.m3u8', (req, res) => {
  const s = getSession(req.params.sid);
  const t = s?.subtitles?.find((x) => x.id === req.params.subId);
  if (!t) return res.status(404).end();
  res.type('application/vnd.apple.mpegurl').set('Cache-Control', 'no-store').send(subtitlePlaylist(s, `${t.url}?hls=1`));
});
api.get('/hls/:sid/seg-:n.ts', wrap(async (req, res) => {
  const s = getSession(req.params.sid);
  if (!s) return res.status(404).end();
  try {
    const n = Number(req.params.n);
    const file = await segment(s, n);
    res.type('video/mp2t').set('Cache-Control', 'no-store').sendFile(file, INTERNAL, () => served(s, n));
  } catch (e) { res.status(e.status || 500).json({ error: e.message }); }
}));
api.delete('/hls/:sid', (req, res) => { closeSession(req.params.sid); res.json({ ok: true }); });

// ---- the host's Share switch (owner only) -----------------------------------------------------
// Credentials for the host's Android app (its built-in file server reports to us over the LAN).
api.get('/host/agent', auth.requireOwner, (req, res) => res.json({ token: AGENT_TOKEN, server: ip, port: config.httpPort }));

api.post('/host/share', auth.requireOwner, (req, res) => {
  if (req.body?.on && !agent.online) return res.status(409).json({ error: 'host_not_set_up' });
  setSharing(req.body?.on);
  res.json({ sharing: agent.sharing });
});

// A session always starts and ends with sharing off and no streams running.
bus.on('session', (what) => {
  closeAllSessions();
  if (agent.sharing) setSharing(false);
  console.log(`[share] session ${what}: sharing off`);
});

bus.on('agent', () => rescan()); // host phone came online / went offline: refresh its media

const AGENT_JS = path.join(path.dirname(new URL(import.meta.url).pathname), '../agent/agent.js');
function agentInstaller(server, port, token) {
  return `#!/data/data/com.termux/files/usr/bin/bash
# Pocket Media host agent installer (runs in Termux on the host phone)
set -e
echo "== Pocket Media: setting up this phone as the host (takes a few minutes) =="
export DEBIAN_FRONTEND=noninteractive
yes | pkg update -y >/dev/null 2>&1 || true
yes | pkg install -y nodejs-lts termux-services >/dev/null 2>&1
mkdir -p ~/.config/pms-agent ~/pms-agent
curl -fsS http://${server}:${port}/agent/${token}/agent.js -o ~/pms-agent/agent.js
cat > ~/.config/pms-agent/config.json <<CONF
{"server":"${server}","serverPort":${port},"token":"${token}","port":8777,"root":"/storage/emulated/0","name":"$(getprop ro.product.model)"}
CONF
chmod 600 ~/.config/pms-agent/config.json
mkdir -p $PREFIX/var/service/pms-agent/log
printf '#!/data/data/com.termux/files/usr/bin/sh\\nexec 2>&1\\nexec node ~/pms-agent/agent.js\\n' > $PREFIX/var/service/pms-agent/run
printf '#!/data/data/com.termux/files/usr/bin/sh\\nmkdir -p $PREFIX/var/log/sv/pms-agent\\nexec svlogd -tt $PREFIX/var/log/sv/pms-agent\\n' > $PREFIX/var/service/pms-agent/log/run
chmod 700 $PREFIX/var/service/pms-agent/run $PREFIX/var/service/pms-agent/log/run
termux-wake-lock
export SVDIR=$PREFIX/var/service LOGDIR=$PREFIX/var/log
service-daemon start >/dev/null 2>&1 || true
sleep 2
sv-enable pms-agent
echo "== DONE: this phone's media is now visible in Pocket Media =="
`;
}

// owner only
api.get('/devices', auth.requireOwner, (req, res) => res.json({ devices: auth.listDevices() }));
api.post('/devices/:id/approve', auth.requireOwner, (req, res) => res.json({ ok: auth.approveDevice(req.params.id) }));
api.delete('/devices/:id', auth.requireOwner, (req, res) => res.json({ ok: auth.revokeDevice(req.params.id) }));
api.post('/pin', auth.requireOwner, wrap(auth.changePin));
// Invite: the address the owner is using right now (LAN or public ngrok) as a QR code.
api.get('/invite', auth.requireOwner, wrap(async (req, res) => {
  // The QR opens the app/website on this Wi-Fi and joins without typing the PIN.
  const inv = auth.currentInvite();
  const url = `http://${ip}:${config.httpPort}/join?code=${inv.code}`;
  res.json({ url, expiresAt: inv.expiresAt, qr: await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) });
}));
api.post('/library/rescan', auth.requireOwner, (req, res) => { rescan(); res.json({ ok: true }); });
api.get('/certificate', (req, res) => res.json({ fingerprint: caFingerprint(), onboarding: onboardingUrl(), app: appUrl() }));

app.use('/api', api);
app.use('/api', (req, res) => res.status(404).json({ error: 'not_found' }));

// built PWA
app.use(express.static(WEB_DIST, {
  index: false,
  setHeaders: (res, p) => res.setHeader('Cache-Control', p.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache'),
}));
app.get('/{*splat}', (req, res) => {
  const index = path.join(WEB_DIST, 'index.html');
  if (!fs.existsSync(index)) return res.status(503).send('Web app not built yet: run "npm run build"');
  res.set('Cache-Control', 'no-cache').sendFile(index);
});

app.use((err, req, res, next) => {
  console.error('[http]', req.method, req.path, err.message);
  if (!res.headersSent) res.status(err.status || 500).json({ error: err.expose ? err.message : 'server_error' });
});


const CA_HEADERS = { 'Content-Type': 'application/x-x509-ca-cert', 'Content-Disposition': 'attachment; filename="PocketMediaServer-CA.crt"' };
function sendCa(req, res) { res.set(CA_HEADERS).send(caPem()); }

// ---- servers ----------------------------------------------------------------------

const httpsServer = https.createServer({ key: certs.key, cert: certs.cert }, app);
attachWebSocket(httpsServer, () => ip);
httpsServer.listen(config.httpsPort, '0.0.0.0', () => console.log(`[pms] app  ${appUrl()}`));

// Onboarding (plain HTTP): only the CA certificate + instructions; everything else redirects.
const onboarding = http.createServer((req, res) => {
  if (!auth.isPrivateIp(req.socket.remoteAddress)) { res.writeHead(403); return res.end(); }
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/ca.crt') { res.writeHead(200, CA_HEADERS); return res.end(caPem()); }
  // Host-phone agent: heartbeat + one-time installer (both require the secret agent token).
  if (url.pathname === '/agent/heartbeat' && req.method === 'POST') {
    let body = '';
    req.on('data', (d) => { if (body.length < 8192) body += d; });
    req.on('end', () => {
      let ok = false;
      try { ok = heartbeat(req.socket.remoteAddress.replace(/^::ffff:/, ''), JSON.parse(body)); } catch {}
      res.writeHead(ok ? 200 : 403); res.end();
    });
    return;
  }
  const am = url.pathname.match(/^\/agent\/([\w-]+)\/(install\.sh|agent\.js)$/);
  if (am) {
    if (am[1] !== AGENT_TOKEN) { res.writeHead(403); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(am[2] === 'agent.js' ? fs.readFileSync(AGENT_JS) : agentInstaller(ip, config.httpPort, AGENT_TOKEN));
  }
  if (url.pathname === '/setup') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:" });
    return res.end(onboardingPage({ name: config.serverName, appUrl: appUrl(), fingerprint: caFingerprint() }));
  }
  app(req, res); // the full app on plain HTTP (same Wi-Fi only; lanOnly still applies)
});
attachWebSocket(onboarding, () => ip);
onboarding.listen(config.httpPort, '0.0.0.0', () => console.log(`[pms] setup ${onboardingUrl()}`));

// Local admin socket for the `pms` CLI (Termux user only: 0600, not reachable from the network).
const SOCK = path.join(DATA_DIR, 'admin.sock');
fs.rmSync(SOCK, { force: true });
const admin = http.createServer(async (req, res) => {
  const json = (o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  const [, a, b] = req.url.split('/');
  if (a === 'status') return json(status(ip));
  if (a === 'pin') {
    if (req.method !== 'POST') return json({ pinSet: auth.pinIsSet(), app: appUrl() });
    let body = '';
    for await (const c of req) body += c;
    const pin = JSON.parse(body || '{}').pin;
    if (!auth.validPin(pin)) return json({ error: 'PIN must be 6-32 characters' }, 400);
    await auth.setPin(pin);
    return json({ ok: true });
  }
  if (a === 'devices') return json({ devices: auth.listDevices() });
  if (a === 'approve') return json({ ok: auth.approveDevice(b) });
  if (a === 'revoke') return json({ ok: auth.revokeDevice(b) });
  if (a === 'rescan') { rescan(); return json({ ok: true }); }
  json({ error: 'unknown' }, 404);
});
admin.listen(SOCK, () => fs.chmodSync(SOCK, 0o600));

// ---- background (deliberately minimal) -------------------------------------------------

function rescan() {
  return scan(() => bus.emit('library')).catch((e) => console.error('[scan]', e));
}
rescan();
setInterval(rescan, config.rescanMinutes * 60_000).unref();

// Follow Wi-Fi IP changes: re-issue the certificate from the same CA and hot-swap it.
setInterval(async () => {
  const now = lanIp();
  if (now === ip) return;
  try {
    certs = await ensureCerts(now);
    httpsServer.setSecureContext({ key: certs.key, cert: certs.cert });
    console.log(`[pms] IP changed ${ip} -> ${now}`);
    ip = now;
  } catch (e) { console.error('[certs]', e.message); }
}, 30_000).unref();

console.log(`[pms] v${VERSION} server ${SERVER_ID.slice(0, 8)} roots: ${config.roots.map((r) => r.path).join(', ') || '(none)'}`);

function shutdown() {
  console.log('[pms] shutting down');
  shutdownStreams();
  httpsServer.close(); onboarding.close(); admin.close();
  setTimeout(() => process.exit(0), 500).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
