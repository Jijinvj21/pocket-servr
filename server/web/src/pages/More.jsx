import { ChevronRight, FileText, Folder, LogOut, Search, Settings, Smartphone } from "lucide-react";
import { signOut } from "../lib/api.js";
import { useApp } from "../App.jsx";
import { PageHeader } from "../components/Layout.jsx";

const ITEMS = [
  ["docs", "Documents", "PDFs, text and office files", FileText], ["folders", "Folders", "Browse the server's folders", Folder],
  ["search", "Search", "Find any file by name", Search], ["devices", "Devices", "Paired phones, pairing PIN", Smartphone],
  ["settings", "Settings", "Theme, storage, server info", Settings],
];

export default function More() {
  const { me } = useApp();
  const owner = me?.role === "owner";
  return (
    <div className="fade-in">
      <PageHeader title="More" />
      <div className="card mx-4 divide-y divide-black/5 overflow-hidden dark:divide-white/5 md:mx-8">
        {ITEMS.map(([p, label, sub, Icon]) => (
          <a key={p} href={`#/${p}`} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
            <span className="grid size-10 place-items-center rounded-xl bg-accent/10 text-accent"><Icon className="size-5" /></span>
            <div className="flex-1"><p className="font-medium">{label}</p><p className="muted text-xs">{sub}</p></div>
            <ChevronRight className="muted size-5" />
          </a>
        ))}
      </div>
      <button onClick={() => signOut(owner)} className="card mx-4 mt-4 flex w-[calc(100%-2rem)] items-center gap-3 px-4 py-3.5 text-left text-red-600 transition hover:bg-red-500/5 dark:text-red-400 md:mx-8 md:w-[calc(100%-4rem)]">
        <span className="grid size-10 place-items-center rounded-xl bg-red-500/10"><LogOut className="size-5" /></span>
        <div className="flex-1"><p className="font-medium">{owner ? "End session" : "Log out"}</p><p className="text-xs opacity-80">{owner ? "Logs out everyone and deletes the PIN" : "Log out of this device"}</p></div>
      </button>
    </div>
  );
}
