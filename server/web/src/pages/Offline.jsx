import { useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";

/** Shown when the server can't be reached. The UI itself comes from the service-worker cache. */
export default function Offline({ server, onRetry }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="safe-top flex min-h-full items-center justify-center p-6">
      <div className="fade-in max-w-sm text-center">
        <div className="mx-auto mb-5 grid size-20 place-items-center rounded-3xl bg-red-500/10 text-red-500"><WifiOff className="size-10" /></div>
        <h1 className="text-xl font-bold">Can't reach {server?.name || "the server"}</h1>
        <p className="muted mt-2 text-sm">Your files stay on the server phone and are not available offline. Make sure you are on the same Wi-Fi as the server and that it is switched on. Retrying automatically…</p>
        <button className="btn-primary mt-6" disabled={busy} onClick={async () => { setBusy(true); await onRetry(); setBusy(false); }}>
          <RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} />Retry now
        </button>
      </div>
    </div>
  );
}
