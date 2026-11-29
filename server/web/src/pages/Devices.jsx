import { useEffect, useState } from "react";
import { KeyRound, Laptop, Monitor, Smartphone, Tablet, Trash2 } from "lucide-react";
import { api } from "../lib/api.js";
import { fmtAgo } from "../lib/util.js";
import { useApp } from "../App.jsx";
import { PageHeader } from "../components/Layout.jsx";
import { Spinner } from "../components/ui.jsx";

const PLATFORM_ICON = { ios: Smartphone, android: Smartphone, windows: Laptop, mac: Laptop, linux: Monitor, other: Tablet };

export default function Devices() {
  const { me, devices, setDevices, status, epoch } = useApp();
  const owner = me?.role === "owner";
  const [invite, setInvite] = useState(null);
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    if (!owner) return;
    api("/devices").then((r) => setDevices(r.devices)).catch(() => {});
    api("/invite").then(setInvite).catch(() => {});
  }, [owner, epoch]); // eslint-disable-line

  const remove = async (d) => {
    if (!confirm(`Remove "${d.name}"? It is signed out immediately (it can sign in again with the PIN).`)) return;
    setBusy(d.id);
    try { await api(`/devices/${d.id}`, { method: "DELETE" }); setDevices((await api("/devices")).devices); } finally { setBusy(null); }
  };
  const online = new Set(status?.online || []);
  const list = owner ? devices : [me];

  return (
    <div className="fade-in">
      <PageHeader title="Devices" subtitle={owner ? "Who can open your server" : "This device"} />
      <div className="mx-auto max-w-3xl space-y-4 px-4 md:px-8">
        {owner && (
          <section className="card overflow-hidden">
            <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-center">
              <div className="flex-1">
                <div className="mb-2 flex items-center gap-2"><KeyRound className="size-5 text-accent" /><h2 className="font-semibold">Invite someone</h2></div>
                <ol className="muted list-decimal space-y-1 pl-5 text-sm">
                  <li>They scan this QR code or open <span className="break-all font-mono text-xs text-inherit">{invite?.url}</span></li>
                  <li>Tell them your PIN - they type it on the front page</li>
                </ol>
                <a href="#/settings" className="btn-ghost mt-4"><KeyRound className="size-4" />Change PIN</a>
              </div>
              {invite?.qr && <img alt="QR code with the server address" className="mx-auto size-44 rounded-2xl bg-white p-2" src={`data:image/svg+xml;utf8,${encodeURIComponent(invite.qr)}`} />}
            </div>
          </section>
        )}
        <section className="card divide-y divide-black/5 overflow-hidden dark:divide-white/5">
          {!list && <div className="flex justify-center py-8"><Spinner /></div>}
          {list?.map((d) => {
            const Icon = PLATFORM_ICON[d.platform] || Smartphone;
            return (
              <div key={d.id} className="flex items-center gap-3 p-4">
                <span className="relative grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                  <Icon className="size-5" />
                  <span className={`absolute -right-0.5 -top-0.5 size-3 rounded-full ring-2 ring-white dark:ring-zinc-900 ${online.has(d.id) ? "bg-emerald-500" : "bg-zinc-400"}`} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{d.name}{d.id === me.id && <span className="muted font-normal"> · this device</span>}</p>
                  <p className="muted text-xs">{d.role === "owner" ? "Owner" : "Member"} · {online.has(d.id) ? "online now" : `seen ${fmtAgo(d.lastSeen)}`}{d.lastIp ? ` · ${d.lastIp}` : ""}</p>
                </div>
                {owner && d.role !== "owner" && (
                  <button disabled={busy === d.id} onClick={() => remove(d)} className="btn-danger px-3 py-2" aria-label="Remove device"><Trash2 className="size-4" /></button>
                )}
              </div>
            );
          })}
        </section>
        {!owner && <p className="muted text-center text-sm">Only the owner can manage devices and the PIN.</p>}
      </div>
    </div>
  );
}
