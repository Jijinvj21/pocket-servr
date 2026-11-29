// What can this browser play natively? Sent to the server, which picks direct / remux / transcode.
let cached;
export function detectCaps() {
  if (cached) return cached;
  const v = document.createElement("video");
  const a = document.createElement("audio");
  const ok = (el, t) => el.canPlayType(t) !== "";
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/Chrome|Chromium|CriOS|Android|Edg|FxiOS|Firefox/.test(ua);
  const nativeHls = (ios || safari) && ok(v, "application/vnd.apple.mpegurl");
  cached = {
    hls: nativeHls ? "native" : "mse",
    h264: ok(v, "video/mp4; codecs=\"avc1.640028\""),
    hevc: ok(v, "video/mp4; codecs=\"hvc1.1.6.L120.90\""),
    vp9: ok(v, "video/webm; codecs=\"vp9\""),
    av1: ok(v, "video/mp4; codecs=\"av01.0.08M.08\""),
    aac: ok(a, "audio/mp4; codecs=\"mp4a.40.2\""),
    mp3: ok(a, "audio/mpeg"),
    opus: ok(a, "audio/ogg; codecs=\"opus\"") || ok(a, "audio/webm; codecs=\"opus\""),
    vorbis: ok(a, "audio/ogg; codecs=\"vorbis\""),
    flac: ok(a, "audio/flac"),
    ac3: ok(a, "audio/mp4; codecs=\"ac-3\""),
    eac3: ok(a, "audio/mp4; codecs=\"ec-3\""),
    alac: ok(a, "audio/mp4; codecs=\"alac\""),
  };
  return cached;
}
