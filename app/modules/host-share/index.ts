import { requireOptionalNativeModule } from 'expo';

export type HostSession = { key: string; port: number };
export type HostClient = { ip: string; name: string; platform: string; lastSeen: number };

type NativeHostShare = {
  hasFileAccess(): boolean;
  requestFileAccess(): boolean;
  isIgnoringBatteryOptimizations(): boolean;
  requestIgnoreBatteryOptimizations(): boolean;
  start(options: { name: string; port: number }): HostSession;
  stop(): boolean;
  isRunning(): boolean;
  session(): HostSession | null;
  clients(): HostClient[];
  wifiAddress(): string | null;
  storage(): { total: number; free: number };
};

// Android only: iOS does not let apps serve files in the background, so iPhones are clients.
const native = requireOptionalNativeModule<NativeHostShare>('HostShare');

export const HostShare = {
  available: native != null,
  hasFileAccess: () => native?.hasFileAccess() ?? false,
  requestFileAccess: () => native?.requestFileAccess() ?? false,
  isIgnoringBatteryOptimizations: () => native?.isIgnoringBatteryOptimizations() ?? true,
  requestIgnoreBatteryOptimizations: () => native?.requestIgnoreBatteryOptimizations() ?? false,
  start: (name: string, port = 8777): HostSession | null => native?.start({ name, port }) ?? null,
  stop: () => native?.stop() ?? false,
  isRunning: () => native?.isRunning() ?? false,
  session: (): HostSession | null => native?.session() ?? null,
  clients: (): HostClient[] => native?.clients() ?? [],
  wifiAddress: (): string | null => native?.wifiAddress() ?? null,
  storage: () => native?.storage() ?? null,
};
