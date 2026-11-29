import { useEffect, useState } from "react";
import { ChevronRight, Clock, FileText, Film, Folder, HardDrive, Image, Music, Play } from "lucide-react";
import { api } from "../lib/api.js";
import { cleanName, fmtBytes, fmtDuration, go } from "../lib/util.js";
import { useApp } from "../App.jsx";
import { PageHeader } from "../components/Layout.jsx";
import { useFiles, useOpen } from "../components/files.jsx";
import { Thumb } from "../components/ui.jsx";
import { HostShareCard } from "../components/HostShare.jsx";

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Row({ title, items, onOpen, more, wide }) {
  if (!items.length) return null;
  return (
    <section className="mt-7">
      <div className="mb-3 flex items-center justify-between px-4 md:px-8">
        <h2 className="text-lg font-semibold">{title}</h2>
        {more && <a href={more} className="flex items-center text-sm font-medium text-accent">See all<ChevronRight className="size-4" /></a>}
      </div>
      <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-1 md:px-8">
        {items.map((f) => (
          <button key={f.id} onClick={() => onOpen(f, items)} className={`shrink-0 text-left ${wide ? "w-56" : "w-32"}`}>
            <div className="relative">
              <Thumb file={f} className={wide ? "aspect-video w-full" : "aspect-square w-full"} />
              {f.kind === "video" && <span className="absolute bottom-2 left-2 grid size-7 place-items-center rounded-full bg-black/50 text-white backdrop-blur"><Play className="size-3.5 fill-white" /></span>}
              {f.duration > 0 && <div className="absolute inset-x-2 bottom-2 ml-9 h-1 self-end overflow-hidden rounded-full bg-white/30"><div className="h-full bg-accent" style={{ width: `${Math.min(100, (f.position / f.duration) * 100)}%` }} /></div>}
            </div>
            <p className="mt-1.5 line-clamp-2 text-xs font-medium leading-snug">{cleanName(f.name)}</p>
            {f.duration > 0 && <p className="muted text-[11px]">{fmtDuration(f.duration - f.position)} left</p>}
          </button>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const { server, status, epoch, libEpoch, me } = useApp();
  const owner = me?.role === "owner";
  const host = status?.host;
  const open = useOpen();
  const [played, setPlayed] = useState([]);
  const [opened, setOpened] = useState([]);
  const added = useFiles({ kind: "all", sort: "recent", limit: 16 });
  useEffect(() => {
    api("/recent?type=played&limit=12").then((r) => setPlayed(r.items.filter((f) => f.duration && f.position < f.duration - 30))).catch(() => {});
    api("/recent?limit=12").then((r) => setOpened(r.items)).catch(() => {});
  }, [epoch, libEpoch]);

  const kinds = status?.library?.byKind || {};
  const disk = status?.storage?.[0];
  const used = disk ? 1 - disk.free / disk.total : 0;
  const tiles = [["photos", "Photos", Image, "image", "from-fuchsia-500 to-violet-500"], ["videos", "Videos", Film, "video", "from-violet-500 to-blue-500"],
    ["audio", "Audio", Music, "audio", "from-sky-500 to-cyan-400"], ["docs", "Documents", FileText, "document", "from-amber-500 to-orange-500"]];

  return (
    <div className="fade-in">
      <PageHeader title={greeting()} subtitle={owner ? "You are the host of this session" : host ? `Shared by ${host.name}` : server?.name} />
      {owner && <HostShareCard />}
      <div className="grid gap-3 px-4 sm:grid-cols-2 md:px-8 lg:grid-cols-4">
        {tiles.map(([p, label, Icon, k, grad]) => (
          <a key={p} href={`#/${p}`} className="card group flex items-center gap-3 p-4 transition hover:-translate-y-0.5">
            <span className={`grid size-11 place-items-center rounded-xl bg-gradient-to-br ${grad} text-white shadow-lg`}><Icon className="size-5" /></span>
            <div><p className="font-semibold">{label}</p><p className="muted text-xs">{kinds[k]?.count || 0} items · {fmtBytes(kinds[k]?.bytes || 0)}</p></div>
          </a>
        ))}
      </div>
      {disk && (
        <a href="#/settings" className="card mx-4 mt-3 flex items-center gap-3 p-4 md:mx-8">
          <HardDrive className="size-5 text-accent" />
          <div className="flex-1">
            <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">Server storage</span><span className="muted">{fmtBytes(disk.free)} free of {fmtBytes(disk.total)}</span></div>
            <div className="h-2 overflow-hidden rounded-full bg-black/5 dark:bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-accent to-accent2" style={{ width: `${used * 100}%` }} /></div>
          </div>
        </a>
      )}
      <Row title="Continue watching" items={played} onOpen={open} wide />
      <Row title="Recently added" items={added.items} onOpen={open} more="#/search" />
      <Row title="Recently opened" items={opened} onOpen={open} />
      <div className="mx-4 mt-7 md:mx-8"><a href="#/folders" className="card flex items-center gap-3 p-4"><Folder className="size-5 text-accent" /><span className="flex-1 font-medium">Browse folders</span><ChevronRight className="muted size-5" /></a></div>
      {!added.loading && !added.items.length && (
        <p className="muted mx-4 mt-6 flex items-center gap-2 text-sm md:mx-8"><Clock className="size-4" />{owner ? "Nothing shared yet. Tap Share this phone above." : `Nothing shared yet. Waiting for ${host?.name || "the host"} to share their phone.`}</p>
      )}
    </div>
  );
}
