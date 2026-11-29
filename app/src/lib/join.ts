import { Platform } from 'react-native';
import { hostJson } from './api';
import { useSession } from './session';
import type { HostInfo } from './types';

/** "http://192.168.1.20:8777/join?k=KEY" (the host's QR code) -> host address + session key. */
export function parseJoin(data: string): { base: string; key: string } | null {
  const m = /^(https?:\/\/[^/?#]+)\/(?:join|browse)\?(?:.*&)?(?:k|t)=([A-Za-z0-9_-]{16,})/.exec(data.trim());
  return m ? { base: m[1], key: m[2] } : null;
}

export const deviceName = () => (Platform.OS === 'ios' ? 'iPhone' : String((Platform.constants as { Model?: string }).Model || 'Android phone'));

/** Say hello to the host (it lists us as connected) and remember it. */
export async function joinHost(base: string, key: string) {
  const info = await hostJson<HostInfo>(`/hello?name=${encodeURIComponent(deviceName())}&platform=${Platform.OS}`, { base, key });
  await useSession.getState().connect({ base, key, name: info.name });
  useSession.getState().set({ info });
}
