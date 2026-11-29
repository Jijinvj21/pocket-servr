# Pocket Media Server — Architecture, limitations & test report

Host: Redmi Note 7 Pro (`violet`), Snapdragon 675, **Android 10 / MIUI 12.5** (spec said Android 9),
3.7 GB RAM (~1.6 GB free), 50 GB storage. Runs entirely in Termux (F-Droid build 0.119.0-beta.3).
Clients (Android phone, iPhone, PC) are plain browsers / installed PWAs and never relay anything.

## Architecture

```
 Android client      iPhone client       PC browser
 Chrome / PWA        Safari / PWA        Chrome/Edge / PWA
       \                  |                   /
        \   HTTPS :8443 (own local CA) + WSS /ws
         \________________|__________________/
                          v
 ┌────────────── Old phone · Termux · runit (termux-services) ───────────────┐
 │ node src/index.js (Express 5, one process, ~80-120 MB)                  │
 │   auth.js     shared access PIN (scrypt), owner, revoke, hashed tokens,    │
 │               HttpOnly/Secure/SameSite=Strict cookie, LAN-only, Origin chk │
 │   library.js  incremental scan -> SQLite (node:sqlite), search, folders,   │
 │               realpath confinement of every file to its media root         │
 │   media.js    ffprobe cache, keyframe index, thumbnails/previews (FFmpeg,  │
 │               queue of 1), SRT/ASS -> WebVTT                               │
 │   stream.js   direct play (Range) | HLS remux | HLS transcode (MediaCodec  │
 │               -> libx264 fallback), seek restarts, SIGSTOP throttling, GC  │
 │   status.js   WebSocket: status every 5 s, presence, device events         │
 │   certs.js    local CA (10 y) + server cert (800 d), re-issued on IP change │
 │   onboarding  plain HTTP :8088 - CA download + per-platform instructions   │
 │   admin.sock  0600 unix socket for the `pms` CLI                           │
 │ web/dist      React 19 + Vite 8 + Tailwind 4 PWA (built on the phone)      │
 └────────────────────── reads only ▼ (originals never modified) ────────────┘
             /storage/emulated/0/NAS  (configurable: ~/.config/pms/config.json)
```

Data: `~/.local/share/pms/` (pms.db, certs/, thumbs/, previews/, subs/, admin.sock, pairing.json),
temporary HLS segments: `~/.cache/pms/hls/` (wiped at start, 20 min idle TTL, 4 GB cap).

### Playback decision (per file, per client capabilities)

| Source | Client can play it natively | Else (H.264 8-bit video) | Else |
|---|---|---|---|
| any | **direct** (original file, HTTP Range) | **remux**: video copied into HLS/MPEG-TS; audio copied if AAC/MP3, otherwise AAC 160k | **transcode** to H.264 ≤1280 wide + AAC |

* Direct needs MP4/MOV (or WebM) with codecs the browser reports via `canPlayType`; MKV is never direct.
* Remux segments are cut on the file's real keyframes (indexed once with ffprobe, cached in SQLite),
  so playlists are exact and seeking lands precisely. Two-step seek (`-ss` coarse, `-ss` fine + 0.3 s
  margin for B-frame DTS) and `-output_ts_offset` keep one timeline across ffmpeg restarts.
* Transcode uses a fixed 6 s grid with forced keyframes. Hardware `h264_mediacodec` needs NV12 and
  width/height multiples of 16 (enforced); on failure the server switches to libx264 automatically.
* One full transcode at a time (RAM/heat). ffmpeg is paused with SIGSTOP when it is 8 (transcode) or
  20 (remux) segments ahead of the player and killed after 90 s without requests.
* iPhone: native HLS. Android/desktop: hls.js (MSE). Subtitles: `<track>` WebVTT.

## Limitations (and what was done about them)

| Limitation | Handling |
|---|---|
| Service workers / PWA install need HTTPS; no public CA signs `192.168.x.x`. | Own CA; install `PocketMediaServer-CA.crt` once per client (setup page `http://<ip>:8088/`). |
| Wi-Fi IP comes from DHCP. | Server re-issues its certificate from the same CA within 30 s of an IP change (clients keep trusting it), but the address in bookmarks/PWA changes → **reserve the IP in the router**. |
| Browsers cannot discover LAN servers (no mDNS/UDP from web pages). | QR code + manual address. |
| MIUI kills background apps. | Termux exempted from battery optimisation (deviceidle whitelist, RUN_ANY_IN_BACKGROUND allow, MIUI autostart op), `termux-wake-lock`, runit supervision. |
| Start after a phone reboot needs the Termux:Boot add-on (an app install needs a tap on the phone). | APK pre-downloaded to `Download/Termux-Boot.apk`; boot script in `~/.termux/boot/start-pms.sh`. |
| Android blocks `/proc/stat` and battery sysfs for apps. | Load average (sysinfo) + CPU temperature shown; battery "n/a". |
| CPU: software HEVC decode + H.264 encode ≈ 2–2.4× realtime at 720p. | Fine for one stream; second concurrent conversion gets "busy" (503) instead of stuttering both. |
| iOS standalone PWAs have their own cookie jar. | Pair from inside the installed app on iPhone. |
| Windows `curl` (Schannel) rejects IP-address certificates. | Browsers are fine; tests used OpenSSL curl. |
| Local CA private key lives on the server phone. | 0600 in Termux private storage; rotate by deleting `~/.local/share/pms/certs` (clients reinstall CA). |

## Test report (2026-11-28, measured on the phone)

| Phase | Result |
|---|---|
| 1 Environment | ✅ Android 10, Termux OK, storage r/w, FFmpeg 9.1 (libx264, MediaCodec), Node 24, LAN reachable |
| 2 Server + index | ✅ HTTPS with own CA (OpenSSL verify OK, SAN IP), onboarding page, 5 files indexed in 68–146 ms, runit supervision, auto-restart after SIGKILL in < 6 s |
| 3 Pairing/auth | ✅ wrong PIN rejected, PIN single-use, foreign Origin rejected, first device = owner, cookie HttpOnly+Secure, unpaired API → 401, admin CLI |
| 4 Media browser | ✅ built on the phone (Vite 8, 6 s); all screens compiled; visual check is done on the client devices |
| 5 Streaming | ✅ 3 h MKV (H.264+AAC): remux, keyframe index 8 s once then 254 ms; seek to 2 h in 770 ms with exact timestamps (7354.833 s); HEVC+E-AC3 → H.264+AAC transcode on hardware encoder, exact 6 s grid, ~2.5–3 s per 6 s segment; SRT → WebVTT 6 s |
| 6 PWA | ✅ manifest (standalone, 3 icons + maskable), service worker (shell only, never /api), 9 iOS splash screens, apple-touch-icon, CSP |
| 7–8 Client tests | ⏳ need the physical Android phone and iPhone: see INSTALL.md "Acceptance tests" |

## Update 2026-11-28 - shared access PIN (owner request)
- The rotating 6-digit pairing PIN + owner approval was replaced by **one access PIN chosen by the owner**.
  First visit of the front page: "Create your PIN" (6-32 characters) -> that device becomes the owner.
  Everyone else types the same PIN and is signed in immediately (role member).
- PIN stored as scrypt hash (meta.access_pin). Limits: 8 wrong tries per client IP / 10 min (real IP from
  X-Forwarded-For, trusted only from the local ngrok agent), global 15 min lock after 30 failures / 10 min.
- Owner: Settings -> Access PIN (change, optionally sign out all other devices); Devices -> invite QR + remove.
- Server CLI: `pms pin` (is a PIN set?), `pms setpin <pin>` (reset a forgotten PIN).
- Tested via the public URL: short PIN rejected, second setup rejected, wrong/right PIN, member cannot change
  PIN, brute-force limit after 8 tries, PIN change with sign-out revokes the member (401).

## Update 2026-11-28 - Xender-style sessions (owner request)
- Host (owner) "End session" = logout of the owner: **all devices are signed out, the PIN is deleted**, live
  WebSocket clients get `{"type":"device","data":{"status":"revoked"}}` and are disconnected; the front page
  then shows "Create your PIN" again and whoever creates it becomes the new host.
- Member "Log out" signs out only that device.
- Tested via the public URL: member logout affects only itself; host end-session revokes a live WebSocket
  client instantly, old PIN returns `no_pin`, a new session can be created and joined.

## Update 2026-11-29 - no cache, battery, host sharing (owner requests)
- **No server cache**: thumbnails, image previews and subtitles are generated in memory and streamed
  (browser keeps its copy); HLS segments are deleted right after they are played (2 kept for retries),
  the whole HLS session when the player closes or after 90 s idle; sessions are per device.
- **Battery**: server phone via Termux:API (`termux-battery-status`, polled <= 1/min while clients are
  connected; install Download/Termux-API.apk). Host phone via the browser Battery API (Chrome Android),
  sent over the WebSocket and accepted only from the owner; shown in Settings only if the host is a phone.
- **Host shares its own files**: the library shows only the share folder `~/.local/share/pms/share`
  (Termux-private). The host uploads with "Share from this phone" (photos/videos, files, folders;
  raw-body `POST /api/upload?name=&path=`, owner only, sanitised names, no overwrite, free-space check)
  and can remove items. The folder is wiped when a session starts and when the host ends it.
  The server phone's own `/sdcard/NAS` is no longer shown (`mediaRoots: []`); its files are untouched.
- Browsers cannot read a phone's storage by themselves, so the host chooses what to share (like Xender).
- Tested on an isolated instance (HOME override, port 9443): uploads incl. folder + duplicate name +
  traversal name, member blocked from upload/delete, member remux playback of a shared MKV, host delete,
  session end wipes share + HLS.

## Update 2026-11-29 - no cache, battery, host sharing (owner requests)
- **No server cache**: thumbnails, image previews and subtitles are generated in memory and streamed
  (browser keeps its copy); HLS segments are deleted right after they are played (2 kept for retries),
  the whole HLS session when the player closes or after 90 s idle; sessions are per device.
- **Battery**: server phone via Termux:API (`termux-battery-status`, polled <= 1/min while clients are
  connected; install Download/Termux-API.apk). Host phone via the browser Battery API (Chrome Android),
  sent over the WebSocket and accepted only from the owner; shown in Settings only if the host is a phone.
- **Host shares its own files**: the library shows only the share folder `~/.local/share/pms/share`
  (Termux-private). The host uploads with "Share from this phone" (photos/videos, files, folders;
  raw-body `POST /api/upload?name=&path=`, owner only, sanitised names, no overwrite, free-space check)
  and can remove items. The folder is wiped when a session starts and when the host ends it.
  The server phone's own `/sdcard/NAS` is no longer shown (`mediaRoots: []`); its files are untouched.
- Browsers cannot read a phone's storage by themselves, so the host chooses what to share (like Xender).
- Tested on an isolated instance (HOME override, port 9443): uploads incl. folder + duplicate name +
  traversal name, member blocked from upload/delete, member remux playback of a shared MKV, host delete,
  session end wipes share + HLS.
