import { createContext, useContext, useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { api } from "../lib/api.js";
import { detectCaps } from "../lib/caps.js";
import { cleanName, fmtDuration } from "../lib/util.js";
import { Thumb } from "./ui.jsx";

const AudioCtx = createContext(null);
export const useAudio = () => useContext(AudioCtx);

/** One persistent <audio> element for the whole app: keeps playing while you browse. */
export function AudioProvider({ children }) {
  const el = useRef(null);
  const hls = useRef(null);
  const [queue, setQueue] = useState([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState({ t: 0, d: 0 });
  const [error, setError] = useState(null);
  const current = queue[index] || null;

  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    setError(null);
    (async () => {
      try {
        const plan = await api(`/files/${current.id}/play`, { method: "POST", body: { caps: detectCaps() } });
        if (cancelled) return;
        hls.current?.destroy(); hls.current = null;
        const a = el.current;
        if (plan.mode === "direct" || detectCaps().hls === "native" || !Hls.isSupported()) a.src = plan.url;
        else { hls.current = new Hls(); hls.current.loadSource(plan.url); hls.current.attachMedia(a); }
        await a.play().catch(() => {});
      } catch (e) { if (!cancelled) setError(e.status === 503 ? "Server busy, try again" : "Can't play this file"); }
    })();
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: cleanName(current.name), artist: "Pocket Media",
        artwork: [{ src: `/api/files/${current.id}/thumb?v=${current.mtime}`, sizes: "480x480", type: "image/jpeg" }] });
    }
    return () => { cancelled = true; };
  }, [current?.id]); // eslint-disable-line

  const next = () => index < queue.length - 1 && setIndex(index + 1);
  const prev = () => (el.current?.currentTime > 3 ? (el.current.currentTime = 0) : index > 0 && setIndex(index - 1));
  useEffect(() => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.setActionHandler("nexttrack", next);
    navigator.mediaSession.setActionHandler("previoustrack", prev);
  });

  const value = {
    current, playing, time, error, queue,
    playQueue: (items, i) => { setQueue(items); setIndex(i); },
    toggle: () => (el.current.paused ? el.current.play() : el.current.pause()),
    seek: (t) => { el.current.currentTime = t; },
    next, prev,
    stop: () => { el.current.pause(); el.current.removeAttribute("src"); hls.current?.destroy(); hls.current = null; setQueue([]); setIndex(-1); },
  };
  return (
    <AudioCtx.Provider value={value}>
      {children}
      <audio ref={el} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={next}
        onTimeUpdate={(e) => setTime({ t: e.target.currentTime, d: e.target.duration || 0 })} />
    </AudioCtx.Provider>
  );
}

export function MiniPlayer() {
  const a = useAudio();
  if (!a?.current) return null;
  const pct = a.time.d ? (a.time.t / a.time.d) * 100 : 0;
  return (
    <div className="fixed inset-x-2 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 md:bottom-4 md:left-auto md:right-6 md:w-[26rem]">
      <div className="card overflow-hidden bg-white/90 backdrop-blur-xl dark:bg-zinc-900/90">
        <div className="flex items-center gap-3 p-2.5">
          <Thumb file={a.current} className="size-11 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{cleanName(a.current.name)}</p>
            <p className="muted text-xs">{a.error || `${fmtDuration(a.time.t) || "0:00"} / ${fmtDuration(a.time.d) || "--:--"}`}</p>
          </div>
          <button onClick={a.prev} className="rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Previous"><SkipBack className="size-5" /></button>
          <button onClick={a.toggle} className="grid size-10 place-items-center rounded-full bg-accent text-white" aria-label={a.playing ? "Pause" : "Play"}>
            {a.playing ? <Pause className="size-5 fill-white" /> : <Play className="size-5 fill-white" />}
          </button>
          <button onClick={a.next} className="rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Next"><SkipForward className="size-5" /></button>
          <button onClick={a.stop} className="muted rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Close"><X className="size-4" /></button>
        </div>
        <input type="range" min={0} max={a.time.d || 0} step="0.1" value={a.time.t} onChange={(e) => a.seek(Number(e.target.value))}
          className="block h-1 w-full cursor-pointer appearance-none bg-black/10 dark:bg-white/10" style={{ background: `linear-gradient(to right, var(--color-accent) ${pct}%, transparent ${pct}%)` }} aria-label="Seek" />
      </div>
    </div>
  );
}
