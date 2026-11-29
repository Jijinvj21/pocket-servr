import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { ArrowLeft, Captions, Cpu, Download, Info, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { api, rawUrl } from "../lib/api.js";
import { detectCaps } from "../lib/caps.js";
import { cleanName, fmtBytes, fmtDuration } from "../lib/util.js";
import { useApp } from "../App.jsx";
import { Spinner } from "../components/ui.jsx";

const MODE = {
  direct: ["Original file", "Playing the file as-is", Sparkles],
  remux: ["Smart streaming", "Repackaged for this device - no quality loss", Sparkles],
  transcode: ["Converting", "The server converts this format for your device", Cpu],
};

export default function Player({ id }) {
  const { openInfo } = useApp();
  const video = useRef(null);
  const [file, setFile] = useState(null);
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState(null);
  const [resumed, setResumed] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => { api(`/files/${id}`).then((r) => setFile(r.file)).catch(() => setError("This file no longer exists.")); }, [id]);

  useEffect(() => {
    let cancelled = false;
    setPlan(null); setError(null);
    api(`/files/${id}/play`, { method: "POST", body: { caps: detectCaps() } })
      .then((p) => !cancelled && setPlan(p))
      .catch((e) => !cancelled && setError(e.status === 503 ? "Another video is being converted on the server right now. Try again in a moment." : "This file could not be prepared for playback."));
    return () => { cancelled = true; };
  }, [id, attempt]);

  useEffect(() => {
    if (!plan) return;
    const v = video.current;
    let hls = null;
    if (plan.mode === "direct" || detectCaps().hls === "native" || !Hls.isSupported()) v.src = plan.url;
    else {
      hls = new Hls({ maxBufferLength: 60, backBufferLength: 60, fragLoadingTimeOut: 70000, fragLoadingMaxRetry: 4, startPosition: plan.resume > 5 ? plan.resume : -1 });
      hls.loadSource(plan.url);
      hls.attachMedia(v);
      hls.on(Hls.Events.ERROR, (_, d) => {
        if (!d.fatal) return;
        if (d.type === Hls.ErrorTypes.NETWORK_ERROR) hls.startLoad();
        else if (d.type === Hls.ErrorTypes.MEDIA_ERROR) hls.recoverMediaError();
        else setError("Playback failed.");
      });
    }
    const dur = () => plan.duration || v.duration || 0;
    const onMeta = () => {
      if (plan.resume > 5 && plan.resume < dur() - 15) {
        if (!hls) v.currentTime = plan.resume;
        setResumed(plan.resume);
      }
      v.play().catch(() => {});
    };
    let last = 0;
    const save = (force) => {
      const t = v.currentTime;
      if (!t || (!force && Math.abs(t - last) < 10)) return;
      last = t;
      api(`/files/${id}/progress`, { method: "POST", body: { position: t, duration: dur() }, keepalive: true }).catch(() => {});
    };
    const onTime = () => save(false);
    const onPause = () => save(true);
    const onHide = () => document.visibilityState === "hidden" && save(true);
    v.addEventListener("loadedmetadata", onMeta, { once: true });
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("pause", onPause);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      save(true);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("pause", onPause);
      document.removeEventListener("visibilitychange", onHide);
      hls?.destroy();
      v.removeAttribute("src");
      v.load();
      if (plan.session) api(`/hls/${plan.session}`, { method: "DELETE", keepalive: true }).catch(() => {}); // frees ffmpeg on the server
    };
  }, [plan, id]);

  const mode = plan && MODE[plan.mode];
  const ModeIcon = mode?.[2];
  return (
    <div className="fade-in min-h-full bg-black text-white md:bg-transparent md:text-inherit">
      <div className="safe-top flex items-center gap-2 px-2 py-2 md:px-6 md:py-4">
        <button onClick={() => (history.length > 1 ? history.back() : (location.hash = "#/videos"))} className="rounded-full p-2.5 hover:bg-white/10 md:hover:bg-black/5 md:dark:hover:bg-white/10" aria-label="Back"><ArrowLeft /></button>
        <h1 className="min-w-0 flex-1 truncate font-semibold">{file ? cleanName(file.name) : ""}</h1>
      </div>
      <div className="md:px-6">
        <div className="relative mx-auto aspect-video max-h-[75vh] w-full overflow-hidden bg-black md:rounded-2xl">
          <video ref={video} controls playsInline preload="metadata" className="size-full" poster={file ? `/api/files/${file.id}/thumb?v=${file.mtime}` : undefined}>
            {plan?.subtitles.map((s) => <track key={s.id} kind="subtitles" src={s.url} srcLang={s.lang || "und"} label={s.label} />)}
          </video>
          {!plan && !error && (
            <div className="absolute inset-0 grid place-items-center bg-black/60 text-center text-white">
              <div><Spinner className="mx-auto text-white" /><p className="mt-3 text-sm font-medium">Preparing stream…</p><p className="mt-1 text-xs text-white/60">The first play of a large file can take up to ~20 s</p></div>
            </div>
          )}
          {error && (
            <div className="absolute inset-0 grid place-items-center bg-black/80 p-6 text-center text-white">
              <div><p className="text-sm">{error}</p><button onClick={() => setAttempt((n) => n + 1)} className="btn mt-4 bg-white/15 text-white"><RefreshCw className="size-4" />Retry</button></div>
            </div>
          )}
        </div>
      </div>
      <div className="mx-auto max-w-4xl space-y-4 p-4 md:px-6">
        {resumed > 0 && (
          <div className="fade-in flex items-center gap-3 rounded-xl bg-white/10 px-4 py-2.5 text-sm md:bg-accent/10">
            <span className="flex-1">Resumed at {fmtDuration(resumed)}</span>
            <button className="flex items-center gap-1 font-semibold text-accent" onClick={() => { video.current.currentTime = 0; setResumed(0); }}><RotateCcw className="size-4" />Start over</button>
          </div>
        )}
        {mode && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent/20 px-3 py-1 font-semibold text-accent"><ModeIcon className="size-3.5" />{mode[0]}{plan.encoder ? ` · ${plan.encoder === "h264_mediacodec" ? "hardware" : "software"}` : ""}</span>
            <span className="text-white/60 md:muted">{mode[1]}</span>
            {plan.subtitles.length > 0 && <span className="inline-flex items-center gap-1 text-white/60 md:muted"><Captions className="size-3.5" />{plan.subtitles.length} subtitle track{plan.subtitles.length > 1 ? "s" : ""} (CC button)</span>}
          </div>
        )}
        {file && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-white/60 md:muted">{fmtBytes(file.size)} · {file.ext.toUpperCase()}{plan?.duration ? ` · ${fmtDuration(plan.duration)}` : ""}</span>
            <div className="flex-1" />
            <button onClick={() => openInfo(file)} className="btn bg-white/10 text-inherit md:btn-ghost"><Info className="size-4" />Details</button>
            <a href={rawUrl(file, true)} className="btn bg-white/10 text-inherit md:btn-ghost"><Download className="size-4" />Download</a>
          </div>
        )}
      </div>
    </div>
  );
}
