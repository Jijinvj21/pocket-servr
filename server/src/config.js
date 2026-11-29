// Runtime configuration. Defaults are written once to ~/.config/pms/config.json
// and can be edited there (restart the service afterwards).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const HOME = os.homedir();
export const VERSION = '1.0.0';
export const DATA_DIR = path.join(HOME, '.local/share/pms');   // db, certs, thumbs, admin socket
export const CACHE_DIR = path.join(HOME, '.cache/pms');        // HLS segments while a video plays (deleted after use)
export const CONFIG_PATH = path.join(HOME, '.config/pms/config.json');
export const WEB_DIST = path.join(path.dirname(new URL(import.meta.url).pathname), '../web/dist');

const defaults = {
  serverName: 'Pocket Media Server',
  httpsPort: 8443,          // the app (HTTPS, local CA)
  httpPort: 8088,           // onboarding only: CA download + redirect
  mediaRoots: [],           // extra folders of the server phone to show (none: only what the host shares)
  rescanMinutes: 15,
  transcodeMaxWidth: 1280,
  encoder: 'auto',          // auto (hardware first) | mediacodec | libx264
};

for (const d of [DATA_DIR, CACHE_DIR, path.dirname(CONFIG_PATH)]) {
  fs.mkdirSync(d, { recursive: true, mode: 0o700 });
}
if (!fs.existsSync(CONFIG_PATH)) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(defaults, null, 2) + '\n', { mode: 0o600 });
}

export const config = { ...defaults, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) };

// Root 0 is the host phone (remote, read live through its agent). Extra local roots are optional.
config.roots = [{ path: null, name: 'Host phone', remote: true }, ...config.mediaRoots.flatMap((r) => {
  try {
    return [{ path: fs.realpathSync(r), name: path.basename(r) || r }];
  } catch {
    console.warn(`[config] media root not found, skipped: ${r}`);
    return [];
  }
})];
