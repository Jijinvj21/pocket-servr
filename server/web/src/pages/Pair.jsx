import { useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, LoaderCircle, ShieldCheck } from "lucide-react";
import { api } from "../lib/api.js";
import { useApp } from "../App.jsx";

function guessName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return (ua.match(/Android [^;]+; ([^;)]+)/)?.[1] || "Android phone").replace(/ Build.*/, "").trim();
  if (/Windows/.test(ua)) return "Windows PC";
  if (/Macintosh/.test(ua)) return "Mac";
  return "My device";
}

const ERRORS = {
  wrong_pin: "Wrong PIN. Ask the owner for the current PIN.",
  too_many_attempts: "Too many wrong tries from this device. Wait 10 minutes.",
  locked: "Sign-in is locked for 15 minutes after many wrong PINs.",
  pin_too_short: "The PIN must be at least 6 characters.",
  already_set_up: "This server already has a PIN. Reload the page and sign in.",
  no_pin: "The session has ended. Create a new PIN to start a new one.",
};

function Shell({ children }) {
  const { server } = useApp();
  return (
    <div className="safe-top safe-bottom flex min-h-full items-center justify-center bg-gradient-to-b from-accent/15 via-transparent to-transparent p-5">
      <div className="fade-in w-full max-w-sm">
        <div className="mb-8 text-center">
          <img src="/icons/icon-192.png" alt="" className="mx-auto mb-4 size-20 rounded-3xl shadow-xl shadow-accent/30" />
          <h1 className="text-2xl font-bold tracking-tight">{server?.name || "Pocket Media Server"}</h1>
          <p className="muted mt-1 text-sm">Your private photos, videos and files</p>
        </div>
        {children}
      </div>
    </div>
  );
}

function PinInput({ value, onChange, placeholder, autoFocus, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input className="field pr-12 text-center font-mono text-2xl tracking-[0.3em]" type={show ? "text" : "password"} autoComplete={autoComplete}
        placeholder={placeholder} value={value} maxLength={32} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />
      <button type="button" onClick={() => setShow(!show)} className="muted absolute right-3 top-1/2 -translate-y-1/2 p-1" aria-label={show ? "Hide PIN" : "Show PIN"}>
        {show ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
      </button>
    </div>
  );
}

export default function Pair({ onPaired }) {
  const { server, refresh } = useApp();
  const setupMode = !!server?.needsSetup;
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [name, setName] = useState(guessName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => { refresh?.(); }, []); // eslint-disable-line  (pick up a PIN created meanwhile)

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    if (setupMode && pin !== pin2) return setError("The two PINs do not match.");
    setBusy(true);
    try {
      await api(setupMode ? "/setup" : "/pair", { method: "POST", body: { pin, name } });
      onPaired();
    } catch (err) {
      setError(ERRORS[err.code] || "Could not sign in. Is the server reachable?");
      if (err.code === "already_set_up" || err.code === "no_pin") refresh?.(); // session changed meanwhile
      if (!setupMode) setPin("");
    } finally { setBusy(false); }
  };

  return (
    <Shell>
      <form onSubmit={submit} className="card space-y-4 p-5">
        <div className="flex items-center gap-3">
          {setupMode ? <ShieldCheck className="size-5 text-accent" /> : <KeyRound className="size-5 text-accent" />}
          <h2 className="font-semibold">{setupMode ? "Create your PIN" : "Join with PIN"}</h2>
        </div>
        <p className="muted text-sm">
          {setupMode
            ? "Start a session: choose a PIN (6 or more characters). You become the host. Others join by typing the same PIN. When you end the session, everyone is logged out."
            : "Type the PIN the host gave you."}
        </p>
        <PinInput value={pin} onChange={setPin} placeholder="PIN" autoFocus autoComplete={setupMode ? "new-password" : "current-password"} />
        {setupMode && <PinInput value={pin2} onChange={setPin2} placeholder="Repeat PIN" autoComplete="new-password" />}
        <label className="block text-sm"><span className="muted mb-1 block">This device</span>
          <input className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></label>
        {error && <p className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button className="btn-primary w-full py-3" disabled={busy || pin.length < (setupMode ? 6 : 1) || (setupMode && !pin2)}>
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : setupMode ? "Create PIN and start" : "Join"}
        </button>
      </form>
    </Shell>
  );
}

export function Pending({ onCheck }) {
  const { me } = useApp();
  useEffect(() => { const t = setInterval(onCheck, 5000); return () => clearInterval(t); }, [onCheck]);
  return (
    <Shell>
      <div className="card p-6 text-center">
        <ShieldCheck className="mx-auto mb-3 size-10 text-accent" />
        <h2 className="text-lg font-semibold">Waiting for approval</h2>
        <p className="muted mt-2 text-sm">"{me?.name}" is waiting for the owner. This page continues automatically.</p>
        <LoaderCircle className="mx-auto mt-5 size-6 animate-spin text-accent" />
      </div>
    </Shell>
  );
}
