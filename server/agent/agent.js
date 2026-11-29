// Pocket Media host agent - runs in Termux on the HOST phone (the phone that shares its media).
// It lets the Pocket Media Server on the same Wi-Fi list and stream this phone's files.
//   * read-only: it never changes or deletes anything
//   * answers only private (LAN) addresses that present the secret agent token
//   * reports itself (address + storage) to the server every 20 s
// Zero dependencies (Node built-ins only). Config: ~/.config/pms-agent/config.json
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const CONF = JSON.parse(fs.readFileSync(path.join(os.homedir(), '.config/pms-agent/config.json'), 'utf8'));
const ROOT = fs.realpathSync(CONF.root || '/storage/emulated/0');
const SKIP_DIRS = new Set(['Android', 'lost+found']); // app-private data, not user media
const MIME = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', avif: 'image/avif',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', mkv: 'video/x-matroska', webm: 'video/webm', '3gp': 'video/3gpp', avi: 'video/x-msvideo', ts: 'video/mp2t',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg',
  pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', srt: 'text/plain; charset=utf-8', vtt: 'text/vtt',
};

const isPrivate = (ip = '') => /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) || ip === '::1';

// ---- index of the phone's files (cached 30 s) ---------------------------------------------
let list = null;
let listAt = 0;
let walking = null;
async function walk() {
  const out = [];
  const visit = async (rel) => {
    let dir;
    try { dir = await fs.promises.opendir(rel ? path.join(ROOT, rel) : ROOT); } catch { return; }
    for await (const e of dir) {
      if (e.name.startsWith('.') || (!rel && SKIP_DIRS.has(e.name))) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) await visit(r);
      else if (e.isFile()) {
        try { const st = await fs.promises.stat(path.join(ROOT, r)); out.push([r, st.size, Math.floor(st.mtimeMs)]); } catch {}
      }
    }
  };
  await visit('');
  return out;
}
async function getList() {
  if (list && Date.now() - listAt < 30_000) return list;
  walking ||= walk().then((l) => { list = l; listAt = Date.now(); return l; }).finally(() => { walking = null; });
  return walking;
}

/** Absolute path for a relative one, guaranteed inside ROOT (no ../, no symlink escape). */
function resolve(rel) {
  if (!rel || rel.includes('\0')) return null;
  try {
    const abs = fs.realpathSync(path.join(ROOT, rel));
    return abs.startsWith(ROOT + path.sep) ? abs : null;
  } catch { return null; }
}

function sendFile(req, res, abs) {
  const st = fs.statSync(abs);
  if (!st.isFile()) { res.writeHead(404); return res.end(); }
  let start = 0;
  let end = st.size - 1;
  let code = 200;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m) {
    if (m[1] === '') start = Math.max(0, st.size - Number(m[2]));
    else { start = Number(m[1]); if (m[2] !== '') end = Math.min(Number(m[2]), st.size - 1); }
    if (start > end || start >= st.size) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
    code = 206;
  }
  const headers = {
    'content-type': MIME[path.extname(abs).slice(1).toLowerCase()] || 'application/octet-stream',
    'content-length': end - start + 1, 'accept-ranges': 'bytes',
  };
  if (code === 206) headers['content-range'] = `bytes ${start}-${end}/${st.size}`;
  res.writeHead(code, headers);
  if (req.method === 'HEAD') return res.end();
  const stream = fs.createReadStream(abs, { start, end });
  stream.pipe(res);
  res.on('close', () => stream.destroy());
}

function storage() {
  try { const s = fs.statfsSync(ROOT); return { total: s.blocks * s.bsize, free: s.bavail * s.bsize }; } catch { return null; }
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const token = req.headers['x-agent-token'] || url.searchParams.get('t');
  if (!isPrivate(req.socket.remoteAddress) || token !== CONF.token) { res.writeHead(403); return res.end(); }
  try {
    if (url.pathname === '/list') {
      const body = JSON.stringify(await getList());
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(body);
    }
    if (url.pathname === '/file') {
      const abs = resolve(url.searchParams.get('rel'));
      if (!abs) { res.writeHead(404); return res.end(); }
      return sendFile(req, res, abs);
    }
    if (url.pathname === '/stat') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ name: CONF.name, storage: storage() })); }
    res.writeHead(404); res.end();
  } catch (e) {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(CONF.port || 8777, '0.0.0.0', () => console.log(`[agent] sharing ${ROOT} on port ${CONF.port || 8777}`));

// Heartbeat: tells the server where this phone is (its Wi-Fi IP can change) and how full it is.
function heartbeat() {
  const body = JSON.stringify({ token: CONF.token, port: CONF.port || 8777, name: CONF.name, storage: storage() });
  const req = http.request({ host: CONF.server, port: CONF.serverPort || 8088, path: '/agent/heartbeat', method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) }, timeout: 10_000 }, (r) => r.resume());
  req.on('timeout', () => req.destroy());
  req.on('error', () => {});
  req.end(body);
}
heartbeat();
setInterval(heartbeat, 20_000);
