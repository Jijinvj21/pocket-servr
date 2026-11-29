// Video/audio delivery.
//   direct    : the browser plays the original file (HTTP Range).
//   remux     : H.264 video is copied into HLS/MPEG-TS; audio copied if AAC/MP3 else -> AAC.
//               Segment boundaries come from the file's keyframe index, so seeking is exact.
//   transcode : video re-encoded to H.264 (hardware MediaCodec first, libx264 fallback)
//               on a fixed 6 s grid with forced keyframes.
// Segments are produced on demand by one ffmpeg "run" per session. A run is restarted at
// the requested segment when the player seeks, paused (SIGSTOP) when it gets too far
// ahead of the player, and killed when the session goes idle. No cache: played segments are
// deleted right away and the whole session when playback stops. Originals are never written.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { CACHE_DIR, config } from './config.js';
import { isTextSub, keyframes, probe } from './media.js';
import { bus } from './bus.js';

const HLS_DIR = path.join(CACHE_DIR, 'hls');
fs.rmSync(HLS_DIR, { recursive: true, force: true });  // segments are temporary by design
fs.mkdirSync(HLS_DIR, { recursive: true });

const TS_BASE = 1;        // constant output offset: avoids negative DTS so every run shares one timeline
const GRID = 6;             // transcode segment length (s)
const MIN_SEG = 6;          // remux: minimum segment length (s), cut at the next keyframe
const AHEAD = { remux: 10, transcode: 8 };  // segments produced ahead of the player before pausing
const IDLE_KILL = 90_000;   // no requests for 90 s: stop ffmpeg and delete the session (no cache)
const KEEP_BEHIND = 2;      // already-played segments kept for player retries, older ones are deleted

const sessions = new Map();
let hwEncoderBroken = config.encoder === 'libx264';

// ---- capability decision ------------------------------------------------------------

const is8bitH264 = (v) => v?.codec === 'h264' && /^(yuv420p|yuvj420p)$/.test(v.pixFmt || '');
const HLS_AUDIO_COPY = new Set(['aac', 'mp3']);

function pickAudio(info) {
  const tracks = info.audio;
  if (!tracks.length) return null;
  const main = tracks.find((a) => a.default) || tracks[0];
  // Prefer a copyable (AAC) track in the same language: avoids transcoding audio at all.
  return tracks.find((a) => HLS_AUDIO_COPY.has(a.codec) && (a.lang === main.lang || !main.lang)) || main;
}

function canDirect(file, info, caps, audio) {
  const c = info.container;
  const v = info.video;
  const audioOk = !audio || ({ aac: caps.aac, mp3: caps.mp3, opus: caps.opus, vorbis: caps.vorbis, flac: caps.flac,
    ac3: caps.ac3, eac3: caps.eac3, alac: caps.alac, pcm_s16le: true, pcm_s24le: true })[audio.codec];
  if (!v) { // audio-only file
    const audioContainer = /mp3|mp4|mov|m4a|flac|ogg|wav|matroska|webm|aac|adts/.test(c);
    return !!(audioOk && audioContainer && !(file.ext === 'mkv' || file.ext === 'mka'));
  }
  if (/mp4|mov/.test(c)) {
    const videoOk = (is8bitH264(v) && caps.h264) || (v.codec === 'hevc' && caps.hevc && (caps.hls !== 'native' || v.tag === 'hvc1'))
      || (v.codec === 'av1' && caps.av1);
    return !!(videoOk && audioOk);
  }
  if (file.ext === 'webm') return !!(((v.codec === 'vp9' || v.codec === 'vp8') && caps.vp9) || (v.codec === 'av1' && caps.av1)) && !!audioOk;
  return false;
}

/** Decide how this client should play the file. Never throws for unknown formats: falls back to transcode. */
export async function playbackPlan(file, abs, caps) {
  const info = await probe(file, abs);
  const audio = pickAudio(info);
  // Native players show subtitles only from the HLS manifest: prefer HLS when the file has text subtitles.
  const wantsHlsSubs = caps.hlsSubtitles && info.video && info.subtitles.some((s) => isTextSub(s.codec));
  if (!wantsHlsSubs && canDirect(file, info, caps, audio)) return { mode: 'direct', info, audio };
  if (!info.video) return { mode: 'transcode', info, audio, audioOnly: true };
  return { mode: is8bitH264(info.video) ? 'remux' : 'transcode', info, audio };
}

// ---- sessions ---------------------------------------------------------------------------

function buildSegments(plan, kf) {
  const D = plan.info.duration;
  const segs = [];
  if (plan.mode === 'remux') {
    const bounds = [kf[0] ?? 0];
    for (const t of kf) if (t - bounds[bounds.length - 1] >= MIN_SEG && D - t >= 1) bounds.push(t);
    bounds.forEach((s, i) => segs.push({ start: s, dur: (bounds[i + 1] ?? D) - s }));
  } else {
    for (let s = 0; s < D - 0.5; s += GRID) segs.push({ start: s, dur: Math.min(GRID, D - s) });
    if (segs.length > 1 && segs[segs.length - 1].dur < 1) { const last = segs.pop(); segs[segs.length - 1].dur += last.dur; }
  }
  return segs;
}

export async function openSession(file, abs, plan, deviceId) {
  const audioCopy = !!plan.audio && HLS_AUDIO_COPY.has(plan.audio.codec);
  const key = `${deviceId}:${file.id}:${file.mtime}:${plan.mode}:${plan.audio?.index ?? 'none'}`; // per device: closing one never affects another
  const id = crypto.createHash('sha1').update(key).digest('hex').slice(0, 16);
  let s = sessions.get(id);
  if (!s) {
    const kf = plan.mode === 'remux' ? await keyframes(file, abs, plan.info.startTime) : null;
    s = {
      id, fileId: file.id, abs, mode: plan.mode, info: plan.info, audio: plan.audio, audioCopy,
      audioOnly: !!plan.audioOnly, segments: buildSegments(plan, kf), dir: path.join(HLS_DIR, id),
      ready: new Set(), waiters: new Map(), run: null, runSeq: 0, lastAccess: Date.now(), lastSeg: 0,
      encoder: hwEncoderBroken ? 'libx264' : 'h264_mediacodec',
    };
    fs.mkdirSync(s.dir, { recursive: true });
    sessions.set(id, s);
  }
  s.lastAccess = Date.now();
  return s;
}

/** Master playlist with subtitle renditions (AVPlayer / ExoPlayer show them as native tracks). */
export function masterPlaylist(s, subtitles) {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3'];
  for (const t of subtitles) {
    const name = t.label.replace(/"/g, "'");
    lines.push(`#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="${name}",LANGUAGE="${t.lang || 'und'}",DEFAULT=${t.default ? 'YES' : 'NO'},AUTOSELECT=YES,URI="sub-${encodeURIComponent(t.id)}.m3u8"`);
  }
  const bw = Math.round(Math.max(s.info.bitrate || 0, 1_500_000) * 1.1);
  const codecs = s.audioOnly ? '' : ',CODECS="avc1.640028,mp4a.40.2"';
  lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${bw}${codecs}${subtitles.length ? ',SUBTITLES="subs"' : ''}`, 'index.m3u8', '');
  return lines.join('\n');
}

/** One-segment WebVTT media playlist for a subtitle track. */
export function subtitlePlaylist(s, vttUrl) {
  const d = Math.ceil(s.info.duration || 1);
  return ['#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${d}`, '#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD',
    `#EXTINF:${(s.info.duration || 1).toFixed(3)},`, vttUrl, '#EXT-X-ENDLIST', ''].join('\n');
}

/** HLS WebVTT must map cue time 0 to the stream's MPEG-TS timestamp (TS_BASE seconds). */
export const hlsVtt = (text) => text.replace(/^WEBVTT[^\n]*\n/, (m) => `${m}X-TIMESTAMP-MAP=MPEGTS:${TS_BASE * 90000},LOCAL:00:00:00.000\n`);

export function playlist(s) {
  const target = Math.ceil(Math.max(...s.segments.map((x) => x.dur)));
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3', `#EXT-X-TARGETDURATION:${target}`, '#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD'];
  s.segments.forEach((seg, i) => lines.push(`#EXTINF:${seg.dur.toFixed(3)},`, `seg-${i}.ts`));
  lines.push('#EXT-X-ENDLIST', '');
  return lines.join('\n');
}

// ---- ffmpeg runs --------------------------------------------------------------------------

function scaleFor(v) {
  const dispW = Math.round(v.width * (v.sar || 1));
  const w = Math.max(16, Math.floor(Math.min(config.transcodeMaxWidth, dispW) / 16) * 16);
  const h = Math.max(16, Math.round((w * v.height) / dispW / 16) * 16); // x16 keeps MediaCodec happy
  return { w, h };
}

function runArgs(s, k, runId) {
  const start = s.segments[k].start;
  const a = ['-hide_banner', '-nostdin', '-loglevel', 'error'];
  let cuts;
  if (s.mode === 'remux') {
    // Two-step seek: fast jump 30 s early, then trim to just before the keyframe. Copying
    // starts at a keyframe, so video begins exactly at `start`; the 0.3 s margin covers
    // B-frame decode-time offsets. Cut times are relative to the first video packet.
    if (k > 0) {
      const coarse = Math.max(0, start - 30);
      a.push('-ss', coarse.toFixed(3), '-i', s.abs, '-ss', (start - 0.3 - coarse).toFixed(3), '-output_ts_offset', (start - 0.3 + TS_BASE).toFixed(3));
    } else a.push('-i', s.abs, '-output_ts_offset', String(TS_BASE));
    cuts = s.segments.slice(k + 1).map((x) => (x.start - start - 0.1).toFixed(3));
  } else {
    if (k > 0) a.push('-ss', start.toFixed(3), '-i', s.abs, '-output_ts_offset', (start + TS_BASE).toFixed(3));
    else a.push('-i', s.abs, '-output_ts_offset', String(TS_BASE));
    cuts = s.segments.slice(k + 1).map((_, j) => ((j + 1) * GRID - 0.1).toFixed(3));
  }
  if (!s.audioOnly) a.push('-map', `0:${s.info.video.index}`);
  if (s.audio) a.push('-map', `0:${s.audio.index}`);
  if (s.audioOnly) {
    // nothing to do for video
  } else if (s.mode === 'remux') {
    a.push('-c:v', 'copy');
  } else {
    const { w, h } = scaleFor(s.info.video);
    const hw = s.encoder === 'h264_mediacodec';
    a.push('-vf', `scale=${w}:${h},setsar=1,format=${hw ? 'nv12' : 'yuv420p'}`);
    if (hw) a.push('-c:v', 'h264_mediacodec', '-b:v', h > 600 ? '3000k' : '1800k');
    else a.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-maxrate', '4M', '-bufsize', '8M', '-profile:v', 'high', '-level:v', '4.1');
    a.push('-force_key_frames', `expr:gte(t,n_forced*${GRID})`);
  }
  if (s.audio) a.push(...(s.audioCopy ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '160k', '-ac', '2']));
  a.push('-sn', '-dn', '-map_metadata', '-1', '-max_muxing_queue_size', '2048', '-muxdelay', '0', '-muxpreload', '0',
    '-f', 'segment', '-segment_format', 'mpegts');
  if (cuts.length) a.push('-segment_times', cuts.join(','));
  a.push('-segment_list', path.join(s.dir, `run${runId}.csv`), '-segment_list_type', 'csv', path.join(s.dir, `r${runId}-%d.ts`));
  return a;
}

const activeTranscodes = () => [...sessions.values()].filter((x) => x.run && !x.run.exited && x.mode === 'transcode');

function stopRun(s) {
  const r = s.run;
  if (!r || r.exited) return;
  r.cancelled = true;
  try { r.proc.kill('SIGCONT'); r.proc.kill('SIGKILL'); } catch {}
  clearInterval(r.poll);
}

function startRun(s, k) {
  stopRun(s);
  if (s.mode === 'transcode' && !s.audioOnly) {
    // One full transcode at a time (RAM/thermal budget). An idle one is evicted; a busy one wins.
    for (const other of activeTranscodes()) {
      if (other === s) continue;
      if (Date.now() - other.lastAccess < 20_000) throw Object.assign(new Error('Another video is being converted right now'), { status: 503 });
      stopRun(other);
    }
  }
  const runId = ++s.runSeq;
  const proc = spawn('ffmpeg', runArgs(s, k, runId), { stdio: ['ignore', 'ignore', 'pipe'] });
  const r = { id: runId, proc, start: k, produced: 0, exited: false, stopped: false, err: '' };
  s.run = r;
  proc.stderr.on('data', (d) => { if (r.err.length < 8192) r.err += d; });
  const list = path.join(s.dir, `run${runId}.csv`);
  const collect = () => {
    let lines = [];
    try { lines = fs.readFileSync(list, 'utf8').trim().split('\n').filter(Boolean); } catch {}
    while (r.produced < lines.length) {
      const g = k + r.produced;
      const from = path.join(s.dir, `r${runId}-${r.produced}.ts`);
      try { fs.renameSync(from, path.join(s.dir, `seg-${g}.ts`)); } catch {}
      r.produced++;
      s.ready.add(g);
      for (const w of s.waiters.get(g) || []) w.resolve();
      s.waiters.delete(g);
    }
    throttle(s);
  };
  r.poll = setInterval(collect, 250);
  proc.on('close', (code) => {
    if (!r.cancelled) collect();
    clearInterval(r.poll);
    r.exited = true;
    if (r.cancelled) return;
    if (code !== 0 && s.mode === 'transcode' && s.encoder === 'h264_mediacodec' && r.produced === 0) {
      console.warn('[hls] hardware encoder failed, falling back to libx264:', r.err.slice(0, 300));
      hwEncoderBroken = true;
      s.encoder = 'libx264';
      if (s.waiters.size) startRun(s, Math.min(...s.waiters.keys()));
      return;
    }
    if (code !== 0) console.warn(`[hls] ffmpeg exited ${code}:`, r.err.slice(0, 300));
    for (const [g, ws] of s.waiters) if (!s.ready.has(g)) ws.forEach((w) => w.reject(new Error('segment unavailable')));
    s.waiters.clear();
    bus.emit('streams');
  });
  bus.emit('streams');
}

function throttle(s) {
  const r = s.run;
  if (!r || r.exited) return;
  const head = r.start + r.produced;
  const ahead = head - s.lastSeg;
  if (!r.stopped && ahead > AHEAD[s.mode]) { r.proc.kill('SIGSTOP'); r.stopped = true; }
  else if (r.stopped && ahead <= AHEAD[s.mode] / 2) { r.proc.kill('SIGCONT'); r.stopped = false; }
}

/** Resolve the path of segment n, producing it if needed (waits up to 60 s). */
export async function segment(s, n) {
  if (!Number.isInteger(n) || n < 0 || n >= s.segments.length) throw Object.assign(new Error('no such segment'), { status: 404 });
  s.lastAccess = Date.now();
  s.lastSeg = n;
  const file = path.join(s.dir, `seg-${n}.ts`);
  if (s.ready.has(n) && fs.existsSync(file)) { throttle(s); return file; }
  const r = s.run;
  const head = r && !r.exited ? r.start + r.produced : -1;
  if (!(r && !r.exited && n >= r.start && n <= head + 3)) startRun(s, n);
  else throttle(s);
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { status: 504 })), 60_000);
    const list = s.waiters.get(n) || [];
    list.push({ resolve: () => { clearTimeout(t); resolve(); }, reject: (e) => { clearTimeout(t); reject(e); } });
    s.waiters.set(n, list);
  });
  return file;
}

export const getSession = (id) => sessions.get(id);
function dropSession(s) { stopRun(s); fs.rmSync(s.dir, { recursive: true, force: true }); sessions.delete(s.id); }
export function closeSession(id) { const s = sessions.get(id); if (s) dropSession(s); }

/** Called after segment n was sent: delete segments the player has already played. */
export function served(s, n) {
  for (const g of s.ready) {
    if (g < n - KEEP_BEHIND || g > n + 2 * AHEAD[s.mode]) { s.ready.delete(g); fs.rmSync(path.join(s.dir, `seg-${g}.ts`), { force: true }); }
  }
}

export function streamStats() {
  const list = [...sessions.values()].filter((s) => s.run && !s.run.exited);
  return { active: list.length, transcoding: list.filter((s) => s.mode === 'transcode').length, sessions: sessions.size };
}

// Housekeeping: a session nobody requested for 90 s is stopped and its files deleted.
setInterval(() => {
  const now = Date.now();
  for (const s of sessions.values()) if (now - s.lastAccess > IDLE_KILL) dropSession(s);
}, 15_000).unref();

export function shutdownStreams() { for (const s of sessions.values()) stopRun(s); }
export function closeAllSessions() { for (const s of [...sessions.values()]) dropSession(s); }
