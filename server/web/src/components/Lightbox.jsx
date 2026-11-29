import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Info, X } from "lucide-react";
import { imageUrl, rawUrl } from "../lib/api.js";
import { fmtBytes, fmtDate } from "../lib/util.js";
import { useApp } from "../App.jsx";

export default function Lightbox({ items, index: start, onClose }) {
  const { openInfo } = useApp();
  const [i, setI] = useState(start);
  const [loaded, setLoaded] = useState(false);
  const touch = useRef(null);
  const f = items[i];
  const prev = () => i > 0 && (setLoaded(false), setI(i - 1));
  const next = () => i < items.length - 1 && (setLoaded(false), setI(i + 1));

  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowLeft") prev(); if (e.key === "ArrowRight") next(); };
    addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); document.body.style.overflow = ""; };
  });
  useEffect(() => { // preload neighbours for instant swiping
    for (const j of [i - 1, i + 1]) if (items[j]) new Image().src = imageUrl(items[j]);
  }, [i, items]);

  if (!f) return null;
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white"
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => { const dx = e.changedTouches[0].clientX - (touch.current ?? 0); if (Math.abs(dx) > 50) (dx > 0 ? prev() : next()); }}>
      <div className="safe-top absolute inset-x-0 top-0 z-10 flex items-center gap-2 bg-gradient-to-b from-black/70 to-transparent px-3 pb-8 pt-3">
        <button onClick={onClose} className="rounded-full p-2.5 hover:bg-white/10" aria-label="Close"><X /></button>
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{f.name}</p><p className="text-xs text-white/60">{i + 1} / {items.length} · {fmtBytes(f.size)} · {fmtDate(f.mtime)}</p></div>
        <button onClick={() => openInfo(f)} className="rounded-full p-2.5 hover:bg-white/10" aria-label="Info"><Info /></button>
        <a href={rawUrl(f, true)} className="rounded-full p-2.5 hover:bg-white/10" aria-label="Download"><Download /></a>
      </div>
      <div className="relative grid flex-1 place-items-center overflow-hidden">
        {!loaded && <div className="absolute size-10 animate-spin rounded-full border-2 border-white/20 border-t-white" />}
        <img key={f.id} src={imageUrl(f)} alt={f.name} onLoad={() => setLoaded(true)}
          className={`max-h-full max-w-full select-none object-contain transition-opacity duration-200 ${loaded ? "opacity-100" : "opacity-0"}`} draggable={false} />
      </div>
      {i > 0 && <button onClick={prev} className="absolute left-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-3 backdrop-blur hover:bg-white/20 md:block" aria-label="Previous"><ChevronLeft /></button>}
      {i < items.length - 1 && <button onClick={next} className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/10 p-3 backdrop-blur hover:bg-white/20 md:block" aria-label="Next"><ChevronRight /></button>}
    </div>
  );
}
