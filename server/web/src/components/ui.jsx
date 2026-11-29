import { useEffect, useRef, useState } from "react";
import { File, FileText, Film, Image, LoaderCircle, Music } from "lucide-react";
import { thumbUrl } from "../lib/api.js";

export const Spinner = ({ className = "" }) => <LoaderCircle className={`size-7 animate-spin text-accent ${className}`} />;

export function Empty({ icon: Icon = File, title, text, children }) {
  return (
    <div className="fade-in flex flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 grid size-16 place-items-center rounded-2xl bg-accent/10 text-accent"><Icon className="size-8" /></div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {text && <p className="muted mt-1 max-w-sm text-sm">{text}</p>}
      {children}
    </div>
  );
}

export function StatusDot({ state }) {
  const color = state === "online" ? "bg-emerald-500" : state === "connecting" ? "bg-amber-400 animate-pulse" : "bg-red-500";
  const label = state === "online" ? "Connected" : state === "connecting" ? "Connecting" : "Offline";
  return <span title={label} className="inline-flex items-center gap-1.5 text-xs font-medium muted"><span className={`size-2 rounded-full ${color}`} />{label}</span>;
}

export const KIND_ICON = { image: Image, video: Film, audio: Music, document: FileText, other: File };

/** Lazy thumbnail with shimmer placeholder and icon fallback. */
export function Thumb({ file, className = "", rounded = "rounded-xl" }) {
  const [state, setState] = useState(file.kind === "document" || file.kind === "other" ? "none" : "loading");
  const Icon = KIND_ICON[file.kind] || File;
  return (
    <div className={`relative overflow-hidden bg-black/5 dark:bg-white/5 ${rounded} ${className}`}>
      {state !== "none" && state !== "error" && (
        <img src={thumbUrl(file)} alt="" loading="lazy" decoding="async" draggable={false}
          onLoad={() => setState("ok")} onError={() => setState("error")}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-300 ${state === "ok" ? "opacity-100" : "opacity-0"}`} />
      )}
      {state === "loading" && <div className="thumb-shimmer absolute inset-0" />}
      {(state === "none" || state === "error") && <div className="absolute inset-0 grid place-items-center text-zinc-400"><Icon className="size-1/3 max-h-10 max-w-10" /></div>}
    </div>
  );
}

/** Calls onVisible when scrolled into view (infinite lists). */
export function Sentinel({ onVisible, active }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!active || !ref.current) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && onVisible(), { rootMargin: "600px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [active, onVisible]);
  return <div ref={ref} className="h-px" />;
}

export function Segmented({ value, onChange, options }) {
  return (
    <div className="inline-flex rounded-xl bg-black/5 p-1 dark:bg-white/10">
      {options.map(([v, label, Icon]) => (
        <button key={v} onClick={() => onChange(v)}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${value === v ? "bg-white shadow-sm dark:bg-white/15" : "muted"}`}>
          {Icon && <Icon className="size-4" />}{label}
        </button>
      ))}
    </div>
  );
}

export function Sheet({ onClose, children, title }) {
  useEffect(() => {
    const f = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div className="fade-in safe-bottom max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 dark:bg-zinc-900 sm:max-w-lg sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-black/10 dark:bg-white/20 sm:hidden" />
        {title && <h3 className="mb-3 text-lg font-semibold">{title}</h3>}
        {children}
      </div>
    </div>
  );
}
