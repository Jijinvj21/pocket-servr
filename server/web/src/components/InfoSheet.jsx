import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { api, rawUrl } from "../lib/api.js";
import { fmtBytes, fmtDate, fmtDuration } from "../lib/util.js";
import { Sheet, Spinner } from "./ui.jsx";

const Row = ({ k, v }) => v ? <div className="flex justify-between gap-4 py-2 text-sm"><span className="muted shrink-0">{k}</span><span className="min-w-0 break-words text-right font-medium">{v}</span></div> : null;

export default function InfoSheet({ file, onClose }) {
  const [data, setData] = useState(null);
  useEffect(() => { api(`/files/${file.id}`).then(setData).catch(() => setData({ file, info: null })); }, [file]);
  const info = data?.info;
  const v = info?.video;
  return (
    <Sheet onClose={onClose} title="File information">
      <p className="mb-3 break-words text-sm font-medium">{file.name}</p>
      <div className="divide-y divide-black/5 dark:divide-white/10">
        <Row k="Type" v={`${file.kind} · ${file.ext.toUpperCase()}`} />
        <Row k="Size" v={fmtBytes(file.size)} />
        <Row k="Modified" v={fmtDate(file.mtime)} />
        <Row k="Folder" v={file.dir || "/"} />
        {!data && <div className="flex justify-center py-4"><Spinner /></div>}
        {info && <>
          <Row k="Duration" v={fmtDuration(info.duration)} />
          <Row k="Container" v={info.container} />
          {v && <Row k="Video" v={`${v.codec}${v.profile ? ` (${v.profile})` : ""} · ${v.width}×${v.height}${v.fps ? ` · ${Math.round(v.fps * 100) / 100} fps` : ""}`} />}
          {info.audio.map((a) => <Row key={a.index} k="Audio" v={`${a.codec} · ${a.channels} ch${a.lang ? ` · ${a.lang}` : ""}`} />)}
          {info.subtitles.length > 0 && <Row k="Subtitles" v={info.subtitles.map((s) => s.lang || s.codec).join(", ")} />}
          {info.bitrate && <Row k="Bitrate" v={`${(info.bitrate / 1e6).toFixed(1)} Mbit/s`} />}
        </>}
      </div>
      <a href={rawUrl(file, true)} className="btn-primary mt-4 w-full"><Download className="size-4" />Download</a>
    </Sheet>
  );
}
