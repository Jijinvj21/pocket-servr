import { useEffect, useState } from "react";
import { Activity, BatteryCharging, BatteryFull, BatteryLow, BatteryMedium, Cpu, ExternalLink, HardDrive, KeyRound, LogOut, Smartphone, MemoryStick, Monitor, Moon, RefreshCw, Server, Shield, Sun, Thermometer } from "lucide-react";
import { api, signOut } from "../lib/api.js";
import { fmtAgo, fmtBytes } from "../lib/util.js";
import { useApp } from "../App.jsx";
import { PageHeader } from "../components/Layout.jsx";
import { Segmented } from "../components/ui.jsx";

const Stat = ({ icon: Icon, label, value }) => (
  <div className="flex items-center gap-3 rounded-xl bg-black/[0.03] p-3 dark:bg-white/[0.04]">
    <Icon className="size-5 text-accent" /><div className="min-w-0"><p className="muted text-xs">{label}</p><p className="truncate text-sm font-semibold">{value ?? "–"}</p></div>
  </div>
);
const Card = ({ title, icon: Icon, children }) => (
  <section className="card p-5"><h2 className="mb-4 flex items-center gap-2 font-semibold"><Icon className="size-5 text-accent" />{title}</h2>{children}</section>
);
function batteryText(b) {
  if (!b) return null;
  return `${b.level}%${b.charging ? " · charging" : ""}`;
}
const batteryIcon = (b) => (!b ? BatteryMedium : b.charging ? BatteryCharging : b.level > 60 ? BatteryFull : b.level > 25 ? BatteryMedium : BatteryLow);
const uptime = (ms) => { const h = Math.floor(ms / 3.6e6); return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${h} h ${Math.floor((ms % 3.6e6) / 6e4)} min`; };

export default function Settings() {
  const { me, status, theme, setTheme, epoch } = useApp();
  const [cert, setCert] = useState(null);
  const [rescanning, setRescanning] = useState(false);
  useEffect(() => { api("/certificate").then(setCert).catch(() => {}); }, [epoch]);
  const s = status;
  const owner = me?.role === "owner";
  const total = s ? Object.values(s.library.byKind).reduce((a, k) => a + k.count, 0) : 0;

  return (
    <div className="fade-in">
      <PageHeader title="Settings" />
      <div className="mx-auto max-w-3xl space-y-4 px-4 md:px-8">
        <Card title="Appearance" icon={Sun}>
          <Segmented value={theme} onChange={setTheme} options={[["system", "System", Monitor], ["light", "Light", Sun], ["dark", "Dark", Moon]]} />
        </Card>

        <Card title={s?.server.name || "Server"} icon={Server}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Stat icon={Activity} label="Uptime" value={s && uptime(s.server.uptime)} />
            <Stat icon={Cpu} label="Load (1 min)" value={s?.load[0]} />
            <Stat icon={Thermometer} label="CPU temperature" value={s?.temperature ? `${Math.round(s.temperature)} °C` : "n/a"} />
            <Stat icon={MemoryStick} label="Free memory" value={s && `${fmtBytes(s.memory.free)} / ${fmtBytes(s.memory.total)}`} />
            <Stat icon={Activity} label="Active streams" value={s && `${s.streams.active}${s.streams.transcoding ? ` (${s.streams.transcoding} converting)` : ""}`} />
            <Stat icon={Server} label="Address" value={s?.server.ip} />
            <Stat icon={batteryIcon(s?.battery)} label="Server battery" value={batteryText(s?.battery) || "needs Termux:API"} />
          </div>
          <p className="muted mt-3 text-xs">Version {s?.server.version} · ID {s?.server.id.slice(0, 8)}{!s?.battery && " · to show the server battery, install Download/Termux-API.apk on the server phone"}</p>
        </Card>

        <Card title="Storage" icon={HardDrive}>
          {s?.storage.map((d) => (
            <div key={d.name} className="mb-3">
              <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{d.name}</span><span className="muted">{fmtBytes(d.free)} free of {fmtBytes(d.total)}</span></div>
              <div className="h-2.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-accent to-accent2" style={{ width: `${(1 - d.free / d.total) * 100}%` }} /></div>
            </div>
          ))}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <span className="muted flex-1">{total} files indexed · last scan {fmtAgo(s?.scan.lastAt)}{s?.scan.running ? " · scanning…" : ""}</span>
            {owner && <button className="btn-ghost" disabled={rescanning || s?.scan.running} onClick={async () => { setRescanning(true); await api("/library/rescan", { method: "POST" }).catch(() => {}); setTimeout(() => setRescanning(false), 1500); }}>
              <RefreshCw className={`size-4 ${rescanning || s?.scan.running ? "animate-spin" : ""}`} />Rescan</button>}
          </div>
        </Card>

        {s?.host?.mobile && (
          <Card title="Host phone" icon={Smartphone}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <Stat icon={Smartphone} label="Created the PIN" value={s.host.name} />
              <Stat icon={batteryIcon(s.host.battery)} label="Battery" value={batteryText(s.host.battery) || (s.host.platform === "ios" ? "not shared by iPhone" : s.host.online ? "waiting…" : "offline")} />
              <Stat icon={Activity} label="Status" value={s.host.online ? "online" : "offline"} />
              <Stat icon={HardDrive} label="Host storage free" value={s.host.agent?.storage ? `${fmtBytes(s.host.agent.storage.free)} of ${fmtBytes(s.host.agent.storage.total)}` : "needs host helper"} />
              <Stat icon={HardDrive} label="Host storage used" value={s.host.agent?.storage ? fmtBytes(s.host.agent.storage.total - s.host.agent.storage.free) : "–"} />
              <Stat icon={Smartphone} label="Host media" value={s.host.agent?.online ? `${s.host.agent.sharing ? "shared" : "not shared"} · ${s.host.agent.phone}` : "helper not running"} />
            </div>
            {s.host.agent?.storage && (
              <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-black/5 dark:bg-white/10"><div className="h-full rounded-full bg-gradient-to-r from-accent to-accent2" style={{ width: `${(1 - s.host.agent.storage.free / s.host.agent.storage.total) * 100}%` }} /></div>
            )}
            {!s.host.agent?.online && <p className="muted mt-3 text-xs">The host phone's storage and full media appear when the Pocket Media helper runs on it (Termux).</p>}
            {s.host.platform === "ios" && <p className="muted mt-3 text-xs">Safari on iPhone does not let websites read the battery level.</p>}
          </Card>
        )}

        {owner && <PinCard />}

        <Card title="Security" icon={Shield}>
          <p className="muted text-sm">Connections are encrypted with this server's own certificate authority. Only paired devices on your home network can access files.</p>
          {cert && <>
            <p className="mt-3 break-all font-mono text-[11px] muted">SHA-256 {cert.fingerprint}</p>
            <a href={cert.onboarding} className="btn-ghost mt-3"><ExternalLink className="size-4" />Setup page for new devices</a>
          </>}
        </Card>

        <Card title="This device" icon={LogOut}>
          <p className="text-sm"><span className="font-medium">{me?.name}</span> <span className="muted">· {owner ? "host (owner)" : "member"}</span></p>
          {owner && <p className="muted mt-1 text-xs">Ending the session logs out every device and deletes the PIN. The front page then asks for a new PIN.</p>}
          <button onClick={() => signOut(owner)} className="btn-danger mt-3"><LogOut className="size-4" />{owner ? "End session (log out everyone)" : "Log out"}</button>
        </Card>
      </div>
    </div>
  );
}

function PinCard() {
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [others, setOthers] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (pin !== pin2) return setMsg({ bad: true, text: "The two PINs do not match." });
    setBusy(true);
    try {
      const r = await api("/pin", { method: "POST", body: { pin, signOutOthers: others } });
      setMsg({ text: `PIN changed${r.signedOut ? ` - ${r.signedOut} other device${r.signedOut > 1 ? "s" : ""} signed out` : ""}.` });
      setPin(""); setPin2(""); setOthers(false);
    } catch (err) { setMsg({ bad: true, text: err.code === "pin_too_short" ? "The PIN must be at least 6 characters." : "Could not change the PIN." }); }
    finally { setBusy(false); }
  };
  return (
    <Card title="Access PIN" icon={KeyRound}>
      <form onSubmit={save} className="space-y-3">
        <p className="muted text-sm">Everyone signs in with this PIN. Devices already signed in stay signed in unless you sign them out.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="field" type="password" autoComplete="new-password" placeholder="New PIN (6+ characters)" maxLength={32} value={pin} onChange={(e) => setPin(e.target.value)} />
          <input className="field" type="password" autoComplete="new-password" placeholder="Repeat new PIN" maxLength={32} value={pin2} onChange={(e) => setPin2(e.target.value)} />
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={others} onChange={(e) => setOthers(e.target.checked)} className="size-4 accent-[#7c5cff]" />Sign out all other devices</label>
        {msg && <p className={`text-sm ${msg.bad ? "text-red-500" : "text-emerald-600 dark:text-emerald-400"}`}>{msg.text}</p>}
        <button className="btn-primary" disabled={busy || pin.length < 6 || !pin2}>Save new PIN</button>
      </form>
    </Card>
  );
}
