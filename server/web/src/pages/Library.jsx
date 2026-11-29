import { useState } from "react";
import { FileText, Film, Image, Music } from "lucide-react";
import { useApp } from "../App.jsx";
import { PageHeader } from "../components/Layout.jsx";
import { FileCollection, useFiles } from "../components/files.jsx";
import { Empty, Segmented } from "../components/ui.jsx";
import { fmtBytes } from "../lib/util.js";

const META = {
  image: { title: "Photos", icon: Image, empty: "No photos yet" },
  video: { title: "Videos", icon: Film, empty: "No videos yet" },
  audio: { title: "Audio", icon: Music, empty: "No audio yet" },
  document: { title: "Documents", icon: FileText, empty: "No documents yet" },
};

export default function Library({ kind }) {
  const { status, me } = useApp();
  const [sort, setSort] = useState("recent");
  const list = useFiles({ kind, sort });
  const m = META[kind];
  const stat = status?.library?.byKind?.[kind];
  return (
    <div className="fade-in">
      <PageHeader title={m.title} subtitle={stat ? `${stat.count} items · ${fmtBytes(stat.bytes)}` : undefined}
        actions={<Segmented value={sort} onChange={setSort} options={[["recent", "Recent"], ["name", "A–Z"], ["size", "Size"]]} />} />
      <div className="px-2 pt-1 sm:px-4 md:px-8">
        {list.error && <p className="p-4 text-sm text-red-500">Could not load: {list.error.code}</p>}
        {!list.loading && !list.items.length && !list.error && <Empty icon={m.icon} title={m.empty} text={me?.role === "owner" ? "Turn on Share this phone on the Home screen." : "The host is not sharing their phone right now."} />}
        <FileCollection list={list} kind={kind} />
      </div>
    </div>
  );
}
