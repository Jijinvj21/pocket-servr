# Pocket Media — Architecture

```
  Android app (host/member) ─┐                       ┌─ iOS app (member)
  Web app (browser, PWA) ────┼── HTTPS (ngrok) ──┐   │
                             └── HTTPS LAN :8443 ─┼───┘
                                                  ▼
 ┌───────────── Server phone · Termux · runit ─────────────┐
 │ server/src  Node 24 + Express 5 (one process)            │
 │  auth      PIN session (scrypt), cookies + bearer tokens │
 │  library   index of the host phone (via agent) in SQLite │
 │  media     ffprobe, keyframes, thumbnails (in memory)    │
 │  stream    direct | HLS remux | HLS transcode (MediaCodec│
 │            → libx264), per-device sessions, no cache     │
 │  status    WebSocket: status, presence, revocations      │
 │  remote    host agent registry + HTTP proxy              │
 │ ngrok (runit) → public HTTPS URL                         │
 └────────────▲─────────────────────────────────────────────┘
              │ LAN, token: /list /file (Range) + heartbeat
 ┌────────────┴──────────────┐
 │ Host phone                │  Android app: HostShare foreground service (Kotlin)
 │ read-only file server     │  (or the Termux agent `server/agent/agent.js`)
 └───────────────────────────┘
```

## Repository
| Path | What |
|---|---|
| `server/` | backend (`src/`), web PWA (`web/`), Termux host agent (`agent/`), CLI (`bin/pms`) |
| `app/` | Expo / React Native app (TypeScript, expo-router), local native module `modules/host-share` |
| `design-system/pocket-media/` | design system from the ui-ux-pro-max skill |
| `docs/` | PRD, architecture, design, server install notes |
| `.github/workflows/` | Android APK + iOS IPA builds |

## HTTP API (prefix `/api`)
Public: `GET /server`, `GET /me`, `POST /setup {pin,name}`, `POST /pair {pin,name}`, `POST /logout`.
Device (cookie or `Authorization: Bearer`): `GET /status`, `GET /files?kind&q&sort&limit&offset`,
`GET /folders?root&path`, `GET /files/:id`, `GET /files/:id/raw` (Range), `/thumb`, `/preview`,
`POST /files/:id/play {caps}` → `{mode, url, subtitles, resume, session}`, `POST /files/:id/progress`,
`GET /files/:id/subtitles/:sub.vtt`, `GET /recent?type=played|opened`,
`GET /hls/:sid/index.m3u8`, `GET /hls/:sid/master.m3u8`, `GET /hls/:sid/seg-:n.ts`, `DELETE /hls/:sid`.
Owner: `GET /devices`, `DELETE /devices/:id`, `POST /pin {pin, signOutOthers}`, `GET /invite`,
`POST /host/share {on}`, `GET /host/agent` (agent credentials for the host app).
App clients send `X-PMS-Client: app` on `/setup` and `/pair` to receive their bearer token in the body.

## WebSocket `/ws`
Server → client: `hello`, `status` (5 s), `presence`, `devices` (owner), `device {status: revoked}`,
`library`, `streams`. Client → server: `battery {level, charging}` (owner only).

## Host agent protocol (LAN, token in `x-agent-token` header or `t` query)
`GET /list` → `[[relPath, size, mtimeMs], …]` · `GET /file?rel=` (Range, read-only, realpath-confined) ·
`GET /stat` → `{name, storage}`. Heartbeat: `POST http://<server>:8088/agent/heartbeat
{token, port, name, storage}` every 20 s; offline after 60 s.

## Data
`~/.local/share/pms/pms.db` (SQLite): devices (token hashes), files index, probes, keyframes, activity,
meta (server id, PIN hash, agent token). Certificates in `certs/`. HLS segments in `~/.cache/pms/hls`
(deleted after playback). Nothing from the host phone is stored except its file index.

## Deployment (server phone)
runit services `pms`, `ngrok`, `sshd` (termux-services); `~/.termux/boot/start-pms.sh` (Termux:Boot);
`termux-wake-lock`; battery via Termux:API. Logs: `$PREFIX/var/log/sv/<service>/current`.
