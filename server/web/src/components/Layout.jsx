import { Ellipsis, FileText, Film, Folder, House, Image, LogOut, Music, Search, Settings, Smartphone } from "lucide-react";
import { signOut } from "../lib/api.js";
import { useApp } from "../App.jsx";
import { go, useRoute } from "../lib/util.js";
import { MiniPlayer } from "./AudioPlayer.jsx";
import { StatusDot } from "./ui.jsx";

const NAV = [
  ["", "Home", House], ["photos", "Photos", Image], ["videos", "Videos", Film], ["audio", "Audio", Music],
  ["docs", "Documents", FileText], ["folders", "Folders", Folder], ["devices", "Devices", Smartphone], ["settings", "Settings", Settings],
];
const TABS = [["", "Home", House], ["photos", "Photos", Image], ["videos", "Videos", Film], ["audio", "Audio", Music], ["more", "More", Ellipsis]];

export default function Layout({ children }) {
  const { conn, server, me } = useApp();
  const { parts } = useRoute();
  const page = parts[0] || "";
  const full = page === "play";
  const activeTab = TABS.some(([p]) => p === page) ? page : "more";
  return (
    <div className="flex h-full">
      <aside className="safe-top hidden w-64 shrink-0 flex-col border-r border-black/5 bg-white/60 p-4 backdrop-blur dark:border-white/5 dark:bg-white/[0.02] md:flex">
        <div className="mb-6 flex items-center gap-3 px-2 pt-2">
          <img src="/icons/icon-192.png" alt="" className="size-9 rounded-xl" />
          <div className="min-w-0"><p className="truncate font-semibold">{server?.name || "Pocket Media"}</p><StatusDot state={conn} /></div>
        </div>
        <nav className="space-y-1">
          {NAV.map(([p, label, Icon]) => (
            <a key={p} href={`#/${p}`} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${page === p ? "bg-accent text-white shadow-lg shadow-accent/25" : "hover:bg-black/5 dark:hover:bg-white/10"}`}>
              <Icon className="size-5" />{label}
            </a>
          ))}
        </nav>
        <button onClick={() => go("/search")} className="btn-ghost mt-6 justify-start"><Search className="size-4" />Search</button>
        <button onClick={() => signOut(me?.role === "owner")} className="btn-danger mt-auto justify-start"><LogOut className="size-4" />{me?.role === "owner" ? "End session" : "Log out"}</button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {conn === "offline" && <div className="safe-top bg-red-500 px-4 py-1.5 text-center text-xs font-medium text-white">Server unreachable - reconnecting…</div>}
        <main className={`min-h-0 flex-1 overflow-y-auto ${full ? "" : "pb-40 md:pb-24"}`} id="scroller">{children}</main>
        <MiniPlayer />
        {!full && (
          <nav className="safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-black/5 bg-white/80 backdrop-blur-xl dark:border-white/10 dark:bg-ink/80 md:hidden">
            <div className="grid grid-cols-5">
              {TABS.map(([p, label, Icon]) => (
                <a key={p} href={`#/${p}`} className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition ${activeTab === p ? "text-accent" : "muted"}`}>
                  <Icon className="size-6" strokeWidth={activeTab === p ? 2.4 : 1.8} />{label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}

/** Sticky page header with title, connection dot and optional actions. */
export function PageHeader({ title, subtitle, actions, back }) {
  const { conn } = useApp();
  return (
    <header className="safe-top sticky top-0 z-20 bg-zinc-100/80 backdrop-blur-xl dark:bg-ink/80">
      <div className="flex items-center gap-3 px-4 pb-3 pt-3 md:px-8 md:pt-6">
        {back}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
          {subtitle ? <p className="muted truncate text-sm">{subtitle}</p> : <span className="md:hidden"><StatusDot state={conn} /></span>}
        </div>
        {actions}
        <button onClick={() => go("/search")} className="btn-ghost p-2.5 md:hidden" aria-label="Search"><Search className="size-5" /></button>
      </div>
    </header>
  );
}
