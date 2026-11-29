import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import type { Device, ServerInfo, Status } from './types';

// The bearer token lives only in the OS keychain/keystore (expo-secure-store).
const K = { server: 'pms.server', token: 'pms.token' };
export const DEFAULT_SERVER = 'https://jointly-relaxing-sunfish.ngrok-free.app';

type Conn = 'connecting' | 'online' | 'offline';
type SessionState = {
  ready: boolean;
  server: string;
  token: string | null;
  me: Device | null;
  info: ServerInfo | null;
  status: Status | null;
  conn: Conn;
  epoch: number; // bumps on reconnect so screens refetch
  load: () => Promise<void>;
  setServer: (url: string) => Promise<void>;
  signIn: (token: string, me: Device) => Promise<void>;
  signOut: () => Promise<void>;
  set: (p: Partial<SessionState>) => void;
};

export const normalizeServer = (url: string) => {
  let u = url.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  return u;
};

export const useSession = create<SessionState>((set, get) => ({
  ready: false,
  server: DEFAULT_SERVER,
  token: null,
  me: null,
  info: null,
  status: null,
  conn: 'connecting',
  epoch: 0,
  load: async () => {
    const [server, token] = await Promise.all([SecureStore.getItemAsync(K.server), SecureStore.getItemAsync(K.token)]);
    set({ server: server || DEFAULT_SERVER, token, ready: true });
  },
  setServer: async (url) => {
    const server = normalizeServer(url);
    await SecureStore.setItemAsync(K.server, server);
    set({ server });
  },
  signIn: async (token, me) => {
    await SecureStore.setItemAsync(K.token, token);
    set({ token, me });
  },
  signOut: async () => {
    await SecureStore.deleteItemAsync(K.token);
    set({ token: null, me: null, status: null });
  },
  set: (p) => set(p),
}));

export const isOwner = () => useSession.getState().me?.role === 'owner';
