import { useState } from "react";
import { Share2, Smartphone, Usb } from "lucide-react";
import { api } from "../lib/api.js";
import { fmtBytes } from "../lib/util.js";
import { useApp } from "../App.jsx";

/** Host only: switch sharing of this phone's own files on/off (no uploading). */
export function HostShareCard() {
  const { status } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const a = status?.host?.agent;
  const toggle = async () => {
    setBusy(true); setError(null);
    try { await api("/host/share", { method: "POST", body: { on: !a.sharing } }); }
    catch (e) { setError(e.code === "host_not_set_up" ? "The helper is not running on this phone." : "Could not change sharing."); }
    finally { setBusy(false); }
  };
  if (!a) return null;
  return (
    <section className="card mx-4 mb-4 p-5 md:mx-8">
      <h2 className="flex items-center gap-2 font-semibold"><Share2 className="size-5 text-accent" />Share this phone</h2>
      {a.online ? (
        <>
          <p className="muted mt-1 text-sm">{a.sharing
            ? `Everyone in this session can now open the photos, videos and files of ${a.phone}, straight from the phone. Nothing is uploaded.`
            : `Let everyone in this session open the files of ${a.phone} directly. Nothing is uploaded or copied.`}</p>
          {a.storage && <p className="muted mt-2 flex items-center gap-1.5 text-xs"><Smartphone className="size-3.5" />{fmtBytes(a.storage.total - a.storage.free)} used · {fmtBytes(a.storage.free)} free</p>}
          <button disabled={busy} onClick={toggle} className={`${a.sharing ? "btn-danger" : "btn-primary"} mt-4 w-full py-3`}>{a.sharing ? "Stop sharing" : "Share this phone"}</button>
        </>
      ) : (
        <div className="mt-2 space-y-3">
          <p className="muted flex gap-2 text-sm"><Usb className="size-4 shrink-0 translate-y-0.5" />Sharing a phone's own files works in the Pocket Media Android app (a website can't read a phone's storage).</p>
          <a className="btn-primary w-full py-3" href="https://github.com/Jijinvj21/pocket-servr/releases/tag/android-latest" target="_blank" rel="noreferrer">Get the Android app</a>
        </div>
      )}
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </section>
  );
}
