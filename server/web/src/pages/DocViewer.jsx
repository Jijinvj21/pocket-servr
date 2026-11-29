import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Download, ExternalLink, FileText, ZoomIn, ZoomOut } from "lucide-react";
import { api, rawUrl } from "../lib/api.js";
import { fmtBytes, fmtDate } from "../lib/util.js";
import { Spinner } from "../components/ui.jsx";
import { useOpen } from "../components/files.jsx";

const TEXT = new Set(["txt", "md", "csv", "json", "xml", "log", "srt", "vtt", "ass", "html", "htm"]);
const TEXT_LIMIT = 2 * 1024 * 1024;

export default function DocViewer({ id }) {
  const [file, setFile] = useState(null);
  const [error, setError] = useState(false);
  const open = useOpen();
  useEffect(() => { api(`/files/${id}`).then((r) => setFile(r.file)).catch(() => setError(true)); }, [id]);
  useEffect(() => { if (file && ["image", "video", "audio"].includes(file.kind)) { history.back(); open(file); } }, [file]); // eslint-disable-line
  return (
    <div className="fade-in flex h-full flex-col">
      <div className="safe-top sticky top-0 z-20 flex items-center gap-2 border-b border-black/5 bg-zinc-100/80 px-2 py-2 backdrop-blur-xl dark:border-white/5 dark:bg-ink/80 md:px-6">
        <button onClick={() => history.back()} className="btn-ghost p-2.5" aria-label="Back"><ArrowLeft className="size-5" /></button>
        <div className="min-w-0 flex-1"><p className="truncate font-semibold">{file?.name}</p>{file && <p className="muted text-xs">{fmtBytes(file.size)} · {fmtDate(file.mtime)}</p>}</div>
        {file && <a href={rawUrl(file, true)} className="btn-ghost p-2.5" aria-label="Download"><Download className="size-5" /></a>}
      </div>
      <div className="min-h-0 flex-1">
        {error && <p className="p-6 text-center text-sm text-red-500">This file no longer exists.</p>}
        {!file && !error && <div className="flex justify-center py-16"><Spinner /></div>}
        {file?.ext === "pdf" && <PdfView file={file} />}
        {file && TEXT.has(file.ext) && <TextView file={file} />}
        {file && file.kind !== "image" && file.ext !== "pdf" && !TEXT.has(file.ext) && <Generic file={file} />}
      </div>
    </div>
  );
}

function Generic({ file }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 grid size-20 place-items-center rounded-3xl bg-accent/10 text-accent"><FileText className="size-10" /></div>
      <p className="max-w-md break-words font-semibold">{file.name}</p>
      <p className="muted mt-1 text-sm">{file.ext.toUpperCase()} · {fmtBytes(file.size)}. No preview for this format.</p>
      <div className="mt-6 flex gap-2">
        <a href={rawUrl(file, true)} className="btn-primary"><Download className="size-4" />Download</a>
        <a href={rawUrl(file)} target="_blank" rel="noreferrer" className="btn-ghost"><ExternalLink className="size-4" />Open</a>
      </div>
    </div>
  );
}

function TextView({ file }) {
  const [text, setText] = useState(null);
  useEffect(() => {
    fetch(rawUrl(file), { credentials: "same-origin", headers: file.size > TEXT_LIMIT ? { Range: `bytes=0-${TEXT_LIMIT - 1}` } : {} })
      .then((r) => r.text()).then(setText).catch(() => setText("Could not load this file."));
  }, [file]);
  if (text === null) return <div className="flex justify-center py-16"><Spinner /></div>;
  return (
    <div className="mx-auto max-w-4xl p-4">
      {file.size > TEXT_LIMIT && <p className="muted mb-2 text-xs">Showing the first 2 MB. Download for the full file.</p>}
      <pre className="card overflow-x-auto whitespace-pre-wrap break-words p-4 font-mono text-[13px] leading-relaxed">{text}</pre>
    </div>
  );
}

/** PDF via pdf.js (Android Chrome cannot show PDFs inline). Pages render lazily as they scroll in. */
function PdfView({ file }) {
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState(null);
  const [zoom, setZoom] = useState(1);
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    let task;
    let alive = true;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const { default: workerSrc } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
      pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;
      task = pdfjs.getDocument({ url: rawUrl(file), withCredentials: true, isEvalSupported: false });
      const d = await task.promise;
      if (alive) setDoc(d);
    })().catch((e) => alive && setError(e.message || "Could not open PDF"));
    return () => { alive = false; task?.destroy(); };
  }, [file.id]);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box} className="relative h-full overflow-auto bg-zinc-200 dark:bg-zinc-950">
      {error && <p className="p-6 text-center text-sm text-red-500">{error}</p>}
      {!doc && !error && <div className="flex justify-center py-16"><Spinner /></div>}
      {doc && width > 0 && (
        <div className="space-y-3 p-3" style={{ width: Math.max(width, width * zoom) }}>
          {Array.from({ length: doc.numPages }, (_, i) => <PdfPage key={i} doc={doc} n={i + 1} width={(width - 24) * zoom} />)}
        </div>
      )}
      {doc && (
        <div className="fixed bottom-24 right-4 z-30 flex flex-col gap-2 md:bottom-6">
          <button onClick={() => setZoom((z) => Math.min(3, z + 0.25))} className="grid size-11 place-items-center rounded-full bg-accent text-white shadow-lg" aria-label="Zoom in"><ZoomIn className="size-5" /></button>
          <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} className="grid size-11 place-items-center rounded-full bg-accent text-white shadow-lg" aria-label="Zoom out"><ZoomOut className="size-5" /></button>
          <span className="rounded-full bg-black/60 px-2 py-0.5 text-center text-xs text-white">{doc.numPages} p</span>
        </div>
      )}
    </div>
  );
}

function PdfPage({ doc, n, width }) {
  const canvas = useRef(null);
  const holder = useRef(null);
  const [size, setSize] = useState({ w: width, h: width * 1.414 });
  const [visible, setVisible] = useState(n <= 2);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: "800px" });
    io.observe(holder.current);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!visible || !width) return;
    let task;
    let alive = true;
    doc.getPage(n).then((page) => {
      if (!alive) return;
      const base = page.getViewport({ scale: 1 });
      const scale = width / base.width;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vp = page.getViewport({ scale: scale * dpr });
      const c = canvas.current;
      c.width = vp.width; c.height = vp.height;
      setSize({ w: vp.width / dpr, h: vp.height / dpr });
      task = page.render({ canvas: c, canvasContext: c.getContext("2d"), viewport: vp });
      task.promise.catch(() => {});
    });
    return () => { alive = false; task?.cancel(); };
  }, [visible, width, doc, n]);
  return (
    <div ref={holder} className="mx-auto overflow-hidden rounded-md bg-white shadow" style={{ width: size.w, height: size.h }}>
      <canvas ref={canvas} style={{ width: size.w, height: size.h }} />
    </div>
  );
}
