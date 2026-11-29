import { File, Paths } from 'expo-file-system';
import { create } from 'zustand';

/** Playback positions and recently opened files, kept on this phone only (per host). */
type Entry = { position: number; duration: number; at: number };
type History = { entries: Record<string, Entry>; loaded: boolean };
const file = new File(Paths.document, 'history.json');

export const useHistory = create<History>(() => ({ entries: {}, loaded: false }));

export function loadHistory() {
  try { if (file.exists) useHistory.setState({ entries: JSON.parse(file.textSync()), loaded: true }); else useHistory.setState({ loaded: true }); }
  catch { useHistory.setState({ loaded: true }); }
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      // keep the newest 300 entries
      const all = Object.entries(useHistory.getState().entries).sort((a, b) => b[1].at - a[1].at).slice(0, 300);
      file.write(JSON.stringify(Object.fromEntries(all)));
    } catch {}
  }, 500);
}

const key = (host: string, id: string) => `${host}|${id}`;
export function remember(host: string, id: string, position = 0, duration = 0) {
  const prev = useHistory.getState().entries[key(host, id)];
  useHistory.setState((s) => ({ entries: { ...s.entries, [key(host, id)]: { position: position || prev?.position || 0, duration: duration || prev?.duration || 0, at: Date.now() } } }));
  persist();
}
export const positionOf = (host: string, id: string) => useHistory.getState().entries[key(host, id)];
export function recentIds(host: string, onlyPlayed = false) {
  return Object.entries(useHistory.getState().entries)
    .filter(([k, e]) => k.startsWith(`${host}|`) && (!onlyPlayed || e.duration > 0))
    .sort((a, b) => b[1].at - a[1].at)
    .map(([k, e]) => ({ id: k.slice(host.length + 1), ...e }));
}
