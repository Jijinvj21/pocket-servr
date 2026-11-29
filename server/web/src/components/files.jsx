import { useCallback, useEffect, useRef, useState } from "react";
import { Info, Play } from "lucide-react";
import { api } from "../lib/api.js";
import { cleanName, fmtBytes, fmtDate, go } from "../lib/util.js";
import { useApp } from "../App.jsx";
import { useAudio } from "./AudioPlayer.jsx";
import { KIND_ICON, Sentinel, Spinner, Thumb } from "./ui.jsx";

/** Paged file list from the index (infinite scroll). */
export function useFiles({ kind = "all", sort = "recent", q = "", limit = 60 }) {
  const { epoch, libEpoch } = useApp();
  const [items, setItems] = useState([]);
  const [more, setMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const req = useRef(0);
  const offset = useRef(0);
  const key = `${kind}|${sort}|${q}|${limit}`;

  const load = useCallback(async (reset) => {
    const id = ++req.current;
    setLoading(true);
    try {
      const off = reset ? 0 : offset.current;
      const params = new URLSearchParams({ kind, sort, q, limit, offset: off });
      const r = await api(`/files?${params}`);
      if (id !== req.current) return;
      offset.current = off + r.items.length;
      setItems((prev) => (reset ? r.items : [...prev, ...r.items]));
      setMore(r.more);
      setError(null);
    } catch (e) { if (id === req.current) setError(e); }
    finally { if (id === req.current) setLoading(false); }
  }, [key]); // eslint-disable-line

  useEffect(() => { load(true); }, [load, epoch, libEpoch]);
  const loadMore = useCallback(() => { if (!loading && more) load(false); }, [loading, more, load]);
  return { items, more, loading, error, loadMore };
}

/** Open a file in the right viewer. `list` gives photo swipe / audio queue context. */
export function useOpen() {
  const { openLightbox } = useApp();
  const audio = useAudio();
  return (file, list = [file]) => {
    if (file.kind === "image") {
      const imgs = list.filter((f) => f.kind === "image");
      openLightbox(imgs, Math.max(0, imgs.findIndex((f) => f.id === file.id)));
    } else if (file.kind === "video") go(`/play/${file.id}`);
    else if (file.kind === "audio") {
      const tracks = list.filter((f) => f.kind === "audio");
      audio.playQueue(tracks, Math.max(0, tracks.findIndex((f) => f.id === file.id)));
    } else go(`/doc/${file.id}`);
  };
}

export function PhotoGrid({ items, onOpen }) {
  return (
    <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
      {items.map((f) => (
        <button key={f.id} onClick={() => onOpen(f)} className="group relative aspect-square overflow-hidden rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          <Thumb file={f} className="size-full transition duration-300 group-hover:scale-105" rounded="rounded-lg" />
        </button>
      ))}
    </div>
  );
}

export function VideoGrid({ items, onOpen, progress = {} }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((f) => {
        const p = progress[f.id];
        return (
          <button key={f.id} onClick={() => onOpen(f)} className="group text-left focus:outline-none">
            <div className="relative">
              <Thumb file={f} className="aspect-video w-full" />
              <div className="absolute inset-0 grid place-items-center opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                <span className="grid size-12 place-items-center rounded-full bg-black/50 text-white backdrop-blur"><Play className="size-5 fill-white" /></span>
              </div>
              {p > 0 && <div className="absolute inset-x-2 bottom-2 h-1 overflow-hidden rounded-full bg-white/30"><div className="h-full bg-accent" style={{ width: `${Math.min(100, p * 100)}%` }} /></div>}
            </div>
            <p className="mt-2 line-clamp-2 text-sm font-medium leading-snug">{cleanName(f.name)}</p>
            <p className="muted text-xs">{fmtBytes(f.size)} · {f.ext.toUpperCase()}</p>
          </button>
        );
      })}
    </div>
  );
}

export function FileRows({ items, onOpen, active }) {
  const { openInfo } = useApp();
  return (
    <div className="card divide-y divide-black/5 overflow-hidden dark:divide-white/5">
      {items.map((f) => {
        const Icon = KIND_ICON[f.kind];
        return (
          <div key={f.id} className={`flex items-center gap-3 px-3 py-2.5 transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04] ${active === f.id ? "bg-accent/10" : ""}`}>
            <button onClick={() => onOpen(f)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              {f.kind === "document" || f.kind === "other"
                ? <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Icon className="size-5" /></div>
                : <Thumb file={f} className="size-11 shrink-0" />}
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{f.kind === "audio" || f.kind === "video" ? cleanName(f.name) : f.name}</p>
                <p className="muted text-xs">{f.ext.toUpperCase()} · {fmtBytes(f.size)} · {fmtDate(f.mtime)}</p>
              </div>
            </button>
            <button onClick={() => openInfo(f)} className="muted rounded-lg p-2 hover:bg-black/5 dark:hover:bg-white/10" aria-label="File info"><Info className="size-4" /></button>
          </div>
        );
      })}
    </div>
  );
}

/** A file collection with the right presentation for its kind + infinite scroll. */
export function FileCollection({ list, kind, view }) {
  const open = useOpen();
  const audio = useAudio();
  const onOpen = (f) => open(f, list.items);
  const v = view || (kind === "image" ? "photos" : kind === "video" ? "videos" : "rows");
  return (
    <>
      {v === "photos" && <PhotoGrid items={list.items} onOpen={onOpen} />}
      {v === "videos" && <VideoGrid items={list.items} onOpen={onOpen} />}
      {v === "rows" && list.items.length > 0 && <FileRows items={list.items} onOpen={onOpen} active={audio.current?.id} />}
      <Sentinel active={list.more && !list.loading} onVisible={list.loadMore} />
      {list.loading && <div className="flex justify-center py-6"><Spinner /></div>}
    </>
  );
}
