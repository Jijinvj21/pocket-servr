import { useEffect, useState } from "react";
import { ArrowLeft, Search as SearchIcon } from "lucide-react";
import { FileCollection, useFiles } from "../components/files.jsx";
import { Empty } from "../components/ui.jsx";

const KINDS = [["all", "All"], ["image", "Photos"], ["video", "Videos"], ["audio", "Audio"], ["document", "Documents"]];

export default function Search({ initial }) {
  const [text, setText] = useState(initial);
  const [q, setQ] = useState(initial);
  const [kind, setKind] = useState("all");
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  const list = useFiles({ kind, q, sort: q ? "name" : "recent" });
  return (
    <div className="fade-in">
      <div className="safe-top sticky top-0 z-20 space-y-3 bg-zinc-100/80 px-4 pb-3 pt-3 backdrop-blur-xl dark:bg-ink/80 md:px-8 md:pt-6">
        <div className="flex items-center gap-2">
          <button onClick={() => history.back()} className="btn-ghost p-2.5" aria-label="Back"><ArrowLeft className="size-5" /></button>
          <div className="relative flex-1">
            <SearchIcon className="muted absolute left-3.5 top-1/2 size-5 -translate-y-1/2" />
            <input className="field pl-11" placeholder="Search files" value={text} onChange={(e) => setText(e.target.value)} autoFocus type="search" enterKeyHint="search" />
          </div>
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {KINDS.map(([k, label]) => (
            <button key={k} onClick={() => setKind(k)} className={`chip ${kind === k ? "bg-accent text-white" : "bg-black/5 dark:bg-white/10"}`}>{label}</button>
          ))}
        </div>
      </div>
      <div className="px-2 sm:px-4 md:px-8">
        {!list.loading && !list.items.length && <Empty icon={SearchIcon} title={q ? "No matches" : "Nothing here yet"} text={q ? `Nothing named like "${q}".` : undefined} />}
        <FileCollection list={list} kind={kind} view={kind === "image" ? "photos" : kind === "video" ? "videos" : "rows"} />
      </div>
    </div>
  );
}
