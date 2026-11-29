import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, ApiError } from "./lib/api.js";
import { useSocket } from "./lib/socket.js";
import { useRoute } from "./lib/util.js";
import Layout from "./components/Layout.jsx";
import Lightbox from "./components/Lightbox.jsx";
import InfoSheet from "./components/InfoSheet.jsx";
import { AudioProvider } from "./components/AudioPlayer.jsx";
import { Spinner } from "./components/ui.jsx";
import Pair, { Pending } from "./pages/Pair.jsx";
import Offline from "./pages/Offline.jsx";
import Home from "./pages/Home.jsx";
import Library from "./pages/Library.jsx";
import Folders from "./pages/Folders.jsx";
import Player from "./pages/Player.jsx";
import DocViewer from "./pages/DocViewer.jsx";
import Devices from "./pages/Devices.jsx";
import Settings from "./pages/Settings.jsx";
import Search from "./pages/Search.jsx";
import More from "./pages/More.jsx";

const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

function applyTheme(t) {
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

export default function App() {
  const [phase, setPhase] = useState("loading"); // loading | offline | unpaired | pending | ready
  const [me, setMe] = useState(null);
  const [server, setServer] = useState(() => { try { return JSON.parse(localStorage.getItem("pms-server")); } catch { return null; } });
  const [status, setStatus] = useState(null);
  const [devices, setDevices] = useState(null);
  const [epoch, setEpoch] = useState(0);       // bumps on reconnect -> pages refetch
  const [libEpoch, setLibEpoch] = useState(0); // bumps after a library rescan
  const [pairEpoch, setPairEpoch] = useState(0);
  const [theme, setThemeState] = useState(() => localStorage.getItem("pms-theme") || "system");
  const [lightbox, setLightbox] = useState(null);
  const [info, setInfo] = useState(null);

  const setTheme = (t) => { localStorage.setItem("pms-theme", t); setThemeState(t); applyTheme(t); };
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const f = () => theme === "system" && applyTheme("system");
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, [theme]);

  const check = useCallback(async () => {
    try {
      const s = await api("/server");
      setServer(s);
      localStorage.setItem("pms-server", JSON.stringify(s)); // non-sensitive: name/id only
    } catch { setPhase("offline"); return; }
    try {
      const r = await api("/me");
      setMe(r.device);
      setPhase(r.device.status === "approved" ? "ready" : "pending");
    } catch (e) { setPhase(e instanceof ApiError && e.status === 401 ? "unpaired" : "offline"); }
  }, []);

  useEffect(() => { check(); }, [check]);
  useEffect(() => {
    const f = () => { setMe(null); setPhase("unpaired"); };
    addEventListener("pms:unpaired", f);
    return () => removeEventListener("pms:unpaired", f);
  }, []);

  const [conn, sendWs] = useSocket(phase === "ready" || phase === "pending", (m) => {
    if (m.type === "status") setStatus(m.data);
    else if (m.type === "devices") setDevices(m.data);
    else if (m.type === "presence") setStatus((s) => (s ? { ...s, online: m.data.online } : s));
    else if (m.type === "library") { if (!m.data.scan.running) setLibEpoch((n) => n + 1); setStatus((s) => (s ? { ...s, scan: m.data.scan } : s)); }
    else if (m.type === "streams") setStatus((s) => (s ? { ...s, streams: m.data } : s));
    else if (m.type === "pairing") setPairEpoch((n) => n + 1);
    else if (m.type === "device") { if (m.data.status === "approved") check(); else { setMe(null); setPhase("unpaired"); } }
  });

  // The host's phone reports its battery level (Battery API: Chrome on Android; Safari/iPhone has none).
  useEffect(() => {
    if (conn !== "online" || me?.role !== "owner" || !navigator.getBattery) return;
    let bat, timer;
    const report = () => bat && sendWs({ type: "battery", level: bat.level * 100, charging: bat.charging });
    navigator.getBattery().then((b) => {
      bat = b;
      report();
      b.addEventListener("levelchange", report);
      b.addEventListener("chargingchange", report);
      timer = setInterval(report, 60_000);
    }).catch(() => {});
    return () => { clearInterval(timer); bat?.removeEventListener("levelchange", report); bat?.removeEventListener("chargingchange", report); };
  }, [conn, me?.role]); // eslint-disable-line

  // When the connection comes back (server restarted, phone woke up), refetch everything.
  useEffect(() => { if (conn === "online") setEpoch((n) => n + 1); }, [conn]);
  // If the server becomes unreachable at startup, keep retrying quietly.
  useEffect(() => {
    if (phase !== "offline") return;
    const t = setInterval(check, 5000);
    return () => clearInterval(t);
  }, [phase, check]);

  const value = useMemo(() => ({
    me, server, status, devices, setDevices, conn, epoch, libEpoch, pairEpoch, theme, setTheme, refresh: check,
    openLightbox: (items, index) => setLightbox({ items, index }),
    openInfo: (file) => setInfo(file),
  }), [me, server, status, devices, conn, epoch, libEpoch, pairEpoch, theme, check]);

  if (phase === "loading") return <div className="grid h-full place-items-center"><Spinner /></div>;
  if (phase === "offline") return <Offline server={server} onRetry={check} />;
  if (phase === "unpaired") return <Ctx.Provider value={value}><Pair onPaired={check} /></Ctx.Provider>;
  if (phase === "pending") return <Ctx.Provider value={value}><Pending onCheck={check} /></Ctx.Provider>;

  return (
    <Ctx.Provider value={value}>
      <AudioProvider>
        <Layout><Routes /></Layout>
        {lightbox && <Lightbox {...lightbox} onClose={() => setLightbox(null)} />}
        {info && <InfoSheet file={info} onClose={() => setInfo(null)} />}
      </AudioProvider>
    </Ctx.Provider>
  );
}

function Routes() {
  const { parts, query } = useRoute();
  const [page, id] = parts;
  switch (page) {
    case undefined: return <Home />;
    case "photos": return <Library kind="image" key="image" />;
    case "videos": return <Library kind="video" key="video" />;
    case "audio": return <Library kind="audio" key="audio" />;
    case "docs": return <Library kind="document" key="document" />;
    case "folders": return <Folders root={Number(query.get("root") || 0)} path={query.get("path") || ""} />;
    case "play": return <Player id={id} key={id} />;
    case "doc": return <DocViewer id={id} key={id} />;
    case "devices": return <Devices />;
    case "settings": return <Settings />;
    case "search": return <Search initial={query.get("q") || ""} />;
    case "more": return <More />;
    default: return <Home />;
  }
}
