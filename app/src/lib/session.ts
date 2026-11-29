import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import type { HostConn, HostInfo } from './types';

/** host: this phone shares its files. client: browsing another phone on the same Wi-Fi. */
export type Mode = 'host' | 'client' | null;
const K = { mode: 'pms.mode', host: 'pms.host' };

type SessionState = {
  ready: boolean;
  mode: Mode;
  host: HostConn | null;    // client mode: the phone we are connected to
  info: HostInfo | null;    // latest status of that phone
  conn: 'connecting' | 'online' | 'offline';
  load: () => Promise<void>;
  setMode: (m: Mode) => Promise<void>;
  connect: (h: HostConn) => Promise<void>;
  disconnect: () => Promise<void>;
  set: (p: Partial<SessionState>) => void;
};

export const useSession = create<SessionState>((set) => ({
  ready: false,
  mode: null,
  host: null,
  info: null,
  conn: 'connecting',
  load: async () => {
    const [mode, host] = await Promise.all([SecureStore.getItemAsync(K.mode), SecureStore.getItemAsync(K.host)]);
    let h: HostConn | null = null;
    try { h = host ? JSON.parse(host) : null; } catch {}
    set({ mode: (mode as Mode) || null, host: h, ready: true });
  },
  setMode: async (mode) => {
    if (mode) await SecureStore.setItemAsync(K.mode, mode); else await SecureStore.deleteItemAsync(K.mode);
    set({ mode });
  },
  connect: async (host) => {
    await SecureStore.setItemAsync(K.host, JSON.stringify(host));
    await SecureStore.setItemAsync(K.mode, 'client');
    set({ host, mode: 'client', conn: 'online' });
  },
  disconnect: async () => {
    await Promise.all([SecureStore.deleteItemAsync(K.host), SecureStore.deleteItemAsync(K.mode)]);
    set({ host: null, info: null, mode: null });
  },
  set: (p) => set(p),
}));
