import { useQueryClient } from '@tanstack/react-query';
import * as Battery from 'expo-battery';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { authHeaders } from './api';
import { useSession } from './session';

/**
 * Live connection to the server: status every 5 s, presence, device events (instant logout when
 * the host ends the session). Reconnects with exponential backoff and when the app returns to the
 * foreground. The host reports its battery level over the same socket.
 */
export function useServerSocket() {
  const token = useSession((s) => s.token);
  const server = useSession((s) => s.server);
  const isOwner = useSession((s) => s.me?.role === 'owner');
  const qc = useQueryClient();
  const ws = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!token) return;
    const set = useSession.getState().set;
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let delay = 1000;

    const connect = () => {
      clearTimeout(timer);
      const url = server.replace(/^http/, 'ws') + '/ws';
      // React Native's WebSocket accepts headers as the third argument.
      const sock = new (WebSocket as unknown as new (u: string, p?: string[] | null, o?: { headers: Record<string, string> }) => WebSocket)(url, null, { headers: authHeaders() });
      ws.current = sock;
      sock.onopen = () => {
        delay = 1000;
        set({ conn: 'online', epoch: useSession.getState().epoch + 1 });
      };
      sock.onmessage = (e) => {
        let m: { type: string; data: any };
        try { m = JSON.parse(String(e.data)); } catch { return; }
        if (m.type === 'status') set({ status: m.data });
        else if (m.type === 'presence') { const s = useSession.getState().status; if (s) set({ status: { ...s, online: m.data.online } }); }
        else if (m.type === 'library' && !m.data.scan.running) qc.invalidateQueries();
        else if (m.type === 'devices') qc.setQueryData(['devices'], { devices: m.data });
        else if (m.type === 'device' && m.data.status === 'revoked') useSession.getState().signOut();
      };
      sock.onclose = () => {
        if (closed) return;
        set({ conn: 'offline' });
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 15000);
      };
    };
    connect();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active' && ws.current?.readyState === WebSocket.CLOSED) { delay = 1000; connect(); }
    });
    return () => { closed = true; clearTimeout(timer); sub.remove(); ws.current?.close(); };
  }, [token, server, qc]);

  // Host phone battery -> server (shown to everyone in Settings).
  useEffect(() => {
    if (!token || !isOwner) return;
    const send = async () => {
      try {
        const [level, state] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
        if (level < 0) return;
        const charging = state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL;
        if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify({ type: 'battery', level: level * 100, charging }));
      } catch {}
    };
    send();
    const t = setInterval(send, 60_000);
    const a = Battery.addBatteryLevelListener(send);
    const b = Battery.addBatteryStateListener(send);
    return () => { clearInterval(t); a.remove(); b.remove(); };
  }, [token, isOwner]);
}
