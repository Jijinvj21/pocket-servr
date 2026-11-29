# Pocket Media — Architecture

There is no server: the host phone serves its own files over HTTP on the local network, and client phones talk
to it directly.

```
┌──────────── Host (Android) ────────────┐        same Wi-Fi / hotspot        ┌──── Client (iOS / Android) ────┐
│ Pocket Media app                        │                                    │ Pocket Media app                │
│  host screen: QR, clients, battery      │  QR: http://IP:8777/join?k=KEY      │  scan → GET /hello              │
│  HostShareService (foreground service)  │ ◀────────────────────────────────▶ │  library from GET /list         │
│   └ FileServer :8777 (Kotlin, threads)  │  /list /file (Range) /thumb /stat   │  VLC player, expo-audio,        │
│      reads /storage/emulated/0          │                                    │  expo-image, downloads          │
└─────────────────────────────────────────┘                                    └─────────────────────────────────┘
```

## Host (`app/modules/host-share`, Android only)
- **`HostShareModule`** (Expo module):
  - `start({name, port})` creates a 24-byte random key, starts the service and returns `{key, port}`.
  - Also: `stop`, `isRunning`, `session`, `clients`, `wifiAddress`, `storage`, file-access and battery-optimisation helpers.
- **`HostShareService`**: a foreground service (notification with **Stop hosting**) that holds a partial wake lock and
  a Wi-Fi lock.
- **`FileServer`**: a small HTTP/1.1 server with a thread pool of 12.
  - Every request must carry the key (`t`/`k` query or `x-agent-token` header) and come from a private or LAN address.
  - Paths are confined to shared storage with canonical-path checks.

| Endpoint | Purpose |
|---|---|
| `GET /hello?name&platform` | registers the client (shown on the host) and returns `/stat` |
| `GET /stat` | `{name, platform, storage{total,free}, battery{level,charging}, clients}` |
| `GET /list` | every file as `[relPath, size, mtimeMs]` (cached for 30 s) |
| `GET /file?rel[&dl=1]` | file bytes with HTTP Range support; `dl=1` adds `Content-Disposition` |
| `GET /thumb?rel&size` | JPEG thumbnail: video frame, audio cover art or downscaled image |
| `GET /keyframes?rel` | video keyframe times (used by the legacy server) |
| `GET /join`, `/browse?path` | simple HTML folder browser for phones without the app, or a PC |

## Client (`app/src`)
- **`lib/session.ts`**: `mode` (`host` | `client` | null) and the connected host `{base, key, name}` in SecureStore.
- **`lib/library.ts`**: one `/list` request (React Query, refreshed every 60 s). Filtering by kind, sorting, search,
  folders and counts are done on the phone.
- **`lib/status.ts`**: polls `/stat` every 10 s. A `403` means the host stopped or restarted hosting, so the client
  disconnects.
- **`lib/history.ts`**: resume positions and continue-watching, stored locally in `history.json`.
- **Playback**:
  - Video uses `react-native-vlc-media-player` (libVLC / MobileVLCKit), which plays MKV/HEVC/AC3 and embedded
    subtitles directly from `/file`. Seeking happens through HTTP Range, with no transcoding.
  - Audio uses `expo-audio`, with lock-screen controls.
- **Photos**: `expo-image` loads `/thumb` (480 px) in grids and `/thumb?size=2048` in the viewer.
- **Downloads**: `DownloadTask` from `/file`; photos and videos are saved to the gallery, other files go to the share sheet.

## Routes (expo-router, `Stack.Protected`)
- No mode: `start` (Host / Join) and `scan` (camera QR).
- Host: `host` (dashboard).
- Client: `(tabs)` (Home, Photos, Videos, Audio, More), `player/[id]`, `viewer`, `info/[id]`, `doc/[id]`, `files`,
  `folders`, `search`.
- Always: `settings`.

## Repository
- `app/`: the Expo app (SDK 58, RN 0.88, new architecture) and the local `host-share` native module.
- `.github/workflows/`: `android.yml` (APK release) and `ios.yml` (unsigned IPA).
- `server/`: legacy Termux media server (not used by the app).
