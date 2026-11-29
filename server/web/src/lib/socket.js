import { useEffect, useRef, useState } from "react";

/** WebSocket to the server with automatic reconnection (exponential backoff, wake on focus/online).
 *  Returns [state, send]. */
export function useSocket(enabled, onMessage) {
  const [state, setState] = useState("connecting");
  const sock = useRef(null);
  const handler = useRef(onMessage);
  handler.current = onMessage;
  useEffect(() => {
    if (!enabled) return;
    let ws, timer, delay = 1000, closed = false;
    const connect = () => {
      clearTimeout(timer);
      setState((s) => (s === "online" ? "connecting" : s));
      ws = sock.current = new WebSocket(`wss://${location.host}/ws`);
      ws.onopen = () => { delay = 1000; setState("online"); };
      ws.onmessage = (e) => { try { handler.current(JSON.parse(e.data)); } catch {} };
      ws.onclose = () => {
        if (closed) return;
        setState("offline");
        timer = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 15000);
      };
    };
    const wake = () => { if (document.visibilityState === "visible" && ws?.readyState === WebSocket.CLOSED) { delay = 1000; connect(); } };
    connect();
    document.addEventListener("visibilitychange", wake);
    addEventListener("online", wake);
    return () => {
      closed = true;
      clearTimeout(timer);
      ws?.close();
      document.removeEventListener("visibilitychange", wake);
      removeEventListener("online", wake);
    };
  }, [enabled]);
  const send = (msg) => { if (sock.current?.readyState === WebSocket.OPEN) sock.current.send(JSON.stringify(msg)); };
  return [state, send];
}
