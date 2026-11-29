// FFmpeg/ffprobe helpers: probing, keyframe index, thumbnails, previews, subtitles.
// No-cache design: thumbnails, previews and subtitles are generated on demand and streamed to
// the client; nothing is written to the server's disk (the browser keeps its own copy).
// Every child process is spawned with an argument array (no shell) and a timeout.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { DATA_DIR } from './config.js';
import { db } from './db.js';

for (const old of ['thumbs', 'previews', 'subs']) fs.rmSync(path.join(DATA_DIR, old), { recursive: true, force: true }); // caches of older versions

export function run(cmd, args, { timeout = 60_000, maxOut = 8 << 20 } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    let size = 0;
    let err = '';
    p.stdout.on('data', (d) => { if (size < maxOut) { chunks.push(d); size += d.length; } });
    p.stderr.on('data', (d) => { if (err.length < 64 << 10) err += d; });
    const t = setTimeout(() => p.kill('SIGKILL'), timeout);
    const done = (code, e = err) => { clearTimeout(t); const buf = Buffer.concat(chunks); resolve({ code, buf, out: buf.toString(), err: e }); };
    p.on('close', (code) => done(code));
    p.on('error', (e) => done(-1, e.message));
  });
}

/** Simple FIFO limiter so heavy jobs (thumbnails, scans) never pile up on 8 small cores. */
function limiter(concurrency) {
  let active = 0;
  const queue = [];
  const next = () => {
    if (active >= concurrency || !queue.length) return;
    const { fn, resolve, reject } = queue.shift();
    active++;
    fn().then(resolve, reject).finally(() => { active--; next(); });
  };
  return (fn) => new Promise((resolve, reject) => { queue.push({ fn, resolve, reject }); next(); });
}
const thumbQueue = limiter(1);
const remoteQueue = limiter(4);
const isRemote = (abs) => abs.startsWith('http://') && abs.includes('/file?');

/** JPEG from the host app's /thumb endpoint (fast: the phone makes it locally), or null. */
async function hostThumb(abs, size) {
  try {
    const r = await fetch(`${abs.replace('/file?', '/thumb?')}&size=${size}`, { signal: AbortSignal.timeout(20_000) });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    return buf.length ? buf : null;
  } catch { return null; }
}
const heavyQueue = limiter(1);
const inflight = new Map();
const once = (key, fn) => {
  if (!inflight.has(key)) inflight.set(key, fn().finally(() => inflight.delete(key)));
  return inflight.get(key);
};

// ---- probe ----------------------------------------------------------------------

const getProbe = db.prepare('SELECT data FROM probes WHERE file_id = ? AND mtime = ?');
const putProbe = db.prepare('INSERT OR REPLACE INTO probes (file_id, mtime, data) VALUES (?, ?, ?)');

const num = (v) => (v === undefined || v === 'N/A' ? null : Number(v));
const rate = (r) => { const [a, b] = String(r || '0/1').split('/').map(Number); return b ? a / b : 0; };

export function probe(file, abs) {
  const hit = getProbe.get(file.id, file.mtime);
  if (hit) return Promise.resolve(JSON.parse(hit.data));
  return once(`probe:${file.id}`, async () => {
    const r = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', abs], { timeout: 30_000 });
    if (r.code !== 0) throw new Error('ffprobe failed: ' + r.err.slice(0, 200));
    const j = JSON.parse(r.out);
    const streams = j.streams || [];
    const v = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
    const info = {
      container: j.format?.format_name || '',
      duration: num(j.format?.duration) || num(v?.duration) || 0,
      startTime: num(j.format?.start_time) || 0,
      bitrate: num(j.format?.bit_rate),
      video: v ? {
        index: v.index, codec: v.codec_name, profile: v.profile, pixFmt: v.pix_fmt, tag: v.codec_tag_string,
        width: v.width, height: v.height, fps: rate(v.avg_frame_rate) || rate(v.r_frame_rate),
        sar: rate(v.sample_aspect_ratio && v.sample_aspect_ratio !== '0:1' ? v.sample_aspect_ratio.replace(':', '/') : '1/1') || 1,
      } : null,
      audio: streams.filter((s) => s.codec_type === 'audio').map((s) => ({
        index: s.index, codec: s.codec_name, profile: s.profile, channels: s.channels,
        lang: s.tags?.language || '', title: s.tags?.title || '', default: !!s.disposition?.default,
      })),
      subtitles: streams.filter((s) => s.codec_type === 'subtitle').map((s) => ({
        index: s.index, codec: s.codec_name, lang: s.tags?.language || '', title: s.tags?.title || '',
        default: !!s.disposition?.default, forced: !!s.disposition?.forced,
      })),
    };
    putProbe.run(file.id, file.mtime, JSON.stringify(info));
    return info;
  });
}

// ---- keyframe index (needed for exact HLS segment boundaries when copying video) ----

const getKf = db.prepare('SELECT data FROM keyframes WHERE file_id = ? AND mtime = ?');
const putKf = db.prepare('INSERT OR REPLACE INTO keyframes (file_id, mtime, data) VALUES (?, ?, ?)');

export function keyframes(file, abs, startTime = 0) {
  const hit = getKf.get(file.id, file.mtime);
  if (hit) return Promise.resolve(Array.from(new Float64Array(new Uint8Array(hit.data).buffer)));
  return once(`kf:${file.id}`, () => heavyQueue(async () => {
    // Host phone files: ask the host app, which reads the container's seek index locally in a
    // few seconds (instead of pulling the whole file over Wi-Fi, ~3 min for 1.7 GB).
    if (abs.startsWith('http://') && abs.includes('/file?')) {
      try {
        const r = await fetch(abs.replace('/file?', '/keyframes?'), { signal: AbortSignal.timeout(90_000) });
        if (r.ok) {
          const list = (await r.json()).filter((t) => Number.isFinite(t)).map((t) => Math.round((t - startTime) * 1000) / 1000);
          if (list.length) {
            const sorted = [...new Set(list)].sort((a, b) => a - b);
            putKf.run(file.id, file.mtime, new Uint8Array(new Float64Array(sorted).buffer));
            return sorted;
          }
        }
      } catch {}
    }
    return scanKeyframes(file, abs, startTime);
  }));
}

function scanKeyframes(file, abs, startTime) {
  return new Promise((resolve, reject) => {
    // Reads packet headers only (no decoding): ~17 s for a 1.7 GB movie on this phone.
    const p = spawn('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time,flags', '-of', 'csv=p=0', abs]);
    const times = [];
    readline.createInterface({ input: p.stdout }).on('line', (line) => {
      const [t, flags] = line.split(',');
      if (flags && flags[0] === 'K' && t !== 'N/A') times.push(Number(t) - startTime);
    });
    const timer = setTimeout(() => p.kill('SIGKILL'), 10 * 60_000);
    p.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || !times.length) return reject(new Error('keyframe scan failed'));
      const sorted = [...new Set(times.map((t) => Math.round(t * 1000) / 1000))].sort((a, b) => a - b);
      putKf.run(file.id, file.mtime, new Uint8Array(new Float64Array(sorted).buffer));
      resolve(sorted);
    });
  });
}

// ---- thumbnails & previews (in memory only) ---------------------------------------------

async function jpeg(args) {
  const r = await run('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', ...args, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1'], { timeout: 45_000, maxOut: 16 << 20 });
  return r.code === 0 && r.buf.length ? r.buf : null;
}

/** JPEG Buffer, or null when the file has no picture. */
export function thumbnail(file, abs) {
  if (isRemote(abs)) {
    return once(`thumb:${file.id}`, () => remoteQueue(async () => (await hostThumb(abs, 480)) || thumbQueue(() => ffmpegThumb(file, abs))));
  }
  return once(`thumb:${file.id}`, () => thumbQueue(() => ffmpegThumb(file, abs)));
}

function ffmpegThumb(file, abs) {
  return (async () => {
    const scale = 'scale=480:480:force_original_aspect_ratio=decrease';
    if (file.kind === 'image') return jpeg(['-i', abs, '-vf', scale, '-q:v', '4']);
    if (file.kind === 'video') {
      let seek = 5;
      try { const p = await probe(file, abs); seek = Math.min(120, Math.max(1, (p.duration || 10) * 0.1)); } catch {}
      return (await jpeg(['-ss', String(seek), '-i', abs, '-vf', scale, '-q:v', '5'])) || jpeg(['-i', abs, '-vf', scale, '-q:v', '5']);
    }
    if (file.kind === 'audio') return jpeg(['-i', abs, '-an', '-vf', scale, '-q:v', '4']); // embedded cover art
    return null;
  })();
}

/** Large JPEG Buffer for formats a browser may not display (HEIC/HEIF/TIFF/BMP). */
export function preview(file, abs) {
  const viaFfmpeg = () => thumbQueue(() => jpeg(['-i', abs, '-vf', 'scale=2048:2048:force_original_aspect_ratio=decrease', '-q:v', '3']));
  if (isRemote(abs)) return once(`preview:${file.id}`, () => remoteQueue(async () => (await hostThumb(abs, 2048)) || viaFfmpeg()));
  return once(`preview:${file.id}`, viaFfmpeg);
}

// ---- subtitles ----------------------------------------------------------------------

const TEXT_SUBS = new Set(['subrip', 'srt', 'ass', 'ssa', 'webvtt', 'mov_text', 'text']);
export const isTextSub = (codec) => TEXT_SUBS.has(codec);

/** WebVTT text of an embedded text subtitle stream (or of a sidecar file when index is null). */
export function subtitleVtt(file, abs, index) {
  return once(`sub:${file.id}:${index}`, () => heavyQueue(async () => {
    const map = index === null ? [] : ['-map', `0:${index}`];
    const r = await run('ffmpeg', ['-hide_banner', '-nostdin', '-loglevel', 'error', '-i', abs, ...map, '-c:s', 'webvtt', '-f', 'webvtt', 'pipe:1'], { timeout: 5 * 60_000, maxOut: 32 << 20 });
    if (r.code !== 0) throw new Error('subtitle conversion failed');
    return r.out;
  }));
}
