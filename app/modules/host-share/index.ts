import { requireOptionalNativeModule } from 'expo';

type Storage = { total: number; free: number };
type StartOptions = { token: string; server: string; serverPort: number; port?: number; name: string };

type NativeHostShare = {
  hasFileAccess(): boolean;
  requestFileAccess(): boolean;
  isIgnoringBatteryOptimizations(): boolean;
  requestIgnoreBatteryOptimizations(): boolean;
  isRunning(): boolean;
  start(options: StartOptions): boolean;
  stop(): boolean;
  storage(): Storage;
};

// Android only: iOS does not allow apps to serve files in the background, so the module is absent there.
const native = requireOptionalNativeModule<NativeHostShare>('HostShare');

export const HostShare = {
  available: native != null,
  hasFileAccess: () => native?.hasFileAccess() ?? false,
  requestFileAccess: () => native?.requestFileAccess() ?? false,
  isIgnoringBatteryOptimizations: () => native?.isIgnoringBatteryOptimizations() ?? true,
  requestIgnoreBatteryOptimizations: () => native?.requestIgnoreBatteryOptimizations() ?? false,
  isRunning: () => native?.isRunning() ?? false,
  start: (o: StartOptions) => native?.start({ port: 8777, ...o }) ?? false,
  stop: () => native?.stop() ?? false,
  storage: (): Storage | null => native?.storage() ?? null,
};
