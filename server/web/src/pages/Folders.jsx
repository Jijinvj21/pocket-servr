import { useEffect, useState } from "react";
import { ChevronRight, Folder, FolderOpen, House } from "lucide-react";
import { api } from "../lib/api.js";
import { useApp } from "../App.jsx";
import { PageHeader } from "../components/Layout.jsx";
import { FileRows, PhotoGrid, useOpen } from "../components/files.jsx";
import { Empty, Spinner } from "../components/ui.jsx";
import { useAudio } from "../components/AudioPlayer.jsx";

const link = (root, path) => `#/folders?root=${root}${path ? `&path=${encodeURIComponent(path)}` : ""}`;

export default function Folders({ root, path }) {
  const { epoch, libEpoch, status } = useApp();
  const open = useOpen();
  const audio = useAudio();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    setData(null);
    api(`/folders?root=${root}&path=${encodeURIComponent(path)}`).then((d) => { setData(d); setError(null); }).catch(setError);
  }, [root, path, epoch, libEpoch]);

  const roots = status?.library?.roots || [];
  const crumbs = path ? path.split("/") : [];
  const images = data?.files.filter((f) => f.kind === "image") || [];
  const others = data?.files.filter((f) => f.kind !== "image") || [];
  return (
    <div className="fade-in">
      <PageHeader title={crumbs.length ? crumbs[crumbs.length - 1] : data?.rootName || "Folders"} />
      <nav className="no-scrollbar flex items-center gap-1 overflow-x-auto px-4 pb-3 text-sm md:px-8">
        <a href={link(root, "")} className="flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-medium hover:bg-black/5 dark:hover:bg-white/10"><House className="size-4" />{data?.rootName || "Home"}</a>
        {crumbs.map((c, i) => (
          <span key={i} className="flex shrink-0 items-center gap-1"><ChevronRight className="muted size-4" />
            <a href={link(root, crumbs.slice(0, i + 1).join("/"))} className="rounded-lg px-2 py-1 font-medium hover:bg-black/5 dark:hover:bg-white/10">{c}</a></span>
        ))}
      </nav>
      {roots.length > 1 && !path && (
        <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3 md:px-8">
          {roots.map((r) => <a key={r.index} href={link(r.index, "")} className={`chip ${r.index === root ? "bg-accent text-white" : "bg-black/5 dark:bg-white/10"}`}>{r.name}</a>)}
        </div>
      )}
      <div className="space-y-4 px-2 sm:px-4 md:px-8">
        {error && <Empty icon={FolderOpen} title="Folder not found" text="It may have been moved or deleted." />}
        {!data && !error && <div className="flex justify-center py-10"><Spinner /></div>}
        {data && data.dirs.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {data.dirs.map((d) => (
              <a key={d.path} href={link(root, d.path)} className="card flex items-center gap-3 p-3 transition hover:-translate-y-0.5">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Folder className="size-5" /></span>
                <span className="truncate text-sm font-medium">{d.name}</span>
              </a>
            ))}
          </div>
        )}
        {images.length > 0 && <PhotoGrid items={images} onOpen={(f) => open(f, images)} />}
        {others.length > 0 && <FileRows items={others} onOpen={(f) => open(f, others)} active={audio.current?.id} />}
        {data && !data.dirs.length && !data.files.length && <Empty icon={FolderOpen} title="Empty folder" />}
      </div>
    </div>
  );
}
