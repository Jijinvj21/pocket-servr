# Pocket Media — Product Requirements Document (PRD)

| | |
|---|---|
| Product | Pocket Media (server + Android app + iOS app + web app) |
| Owner | Jijin |
| Status | v1.0 in development — 2026-11-29 |
| Repo | `Jijinvj21/pocket-servr` |

> **Update (2026-11-29): serverless redesign.** The app now works like Xender. One Android phone taps **Host**
> and shows a QR code; other phones tap **Join** and scan it on the same Wi-Fi or hotspot. Clients browse, stream
> (VLC) and download directly from the host. There is no server phone, PIN, tunnel or transcoding. Stopping hosting
> ends the session for everyone. Sections below that mention the server, PIN, ngrok or HLS describe the earlier
> design (`server/`); see [ARCHITECTURE.md](ARCHITECTURE.md) for the current one.

## 1. Summary
Pocket Media turns an **old Android phone into an always-on personal media server**. People join a
**session with a PIN** (like Xender). The **host** — the phone that created the PIN — can **share its own
phone's photos, videos, music and files live**, without uploading anything. Everyone in the session
browses and plays them from the **Android app, the iOS app or the web app**, at home or anywhere through
a public HTTPS address (ngrok).

## 2. Goals and non-goals
**Goals**
- G1. One-tap sessions: create a PIN → share link/QR → others join with the same PIN.
- G2. Host shares its phone's media **in place** (no upload, no copies, nothing kept on the server).
- G3. Every video plays on every device (direct play, smart repackaging, or on-the-fly conversion).
- G4. Clean, minimal, fast UI with meaningful motion (design system in `design-system/pocket-media/`).
- G5. Runs 24/7 on a 4 GB RAM phone without babysitting (supervised services, auto-start on boot).

**Non-goals (v1)**
- Uploading/syncing files to the server; cloud storage; multi-user accounts.
- An iPhone as host (iOS does not allow apps to serve files in the background).
- Sharing from the web app (browsers cannot read a phone's storage).
- App store publishing (APK/IPA come from GitHub Releases).

## 3. Devices and roles
| Device | Role | Client |
|---|---|---|
| Old Redmi Note 7 Pro (Android 10, Termux) | **Server**: API, streaming, PIN/sessions, web app, ngrok tunnel | — |
| Android phone | **Host** (creates PIN, shares its phone) or member | Android app (or web) |
| iPhone | Member (joins, browses, watches) | iOS app or web (Safari/PWA) |
| PC / any browser | Member | Web app via ngrok URL or LAN |

Terms: **Session** = period between the host creating a PIN and ending it. **Host/owner** = device that
created the PIN. **Member** = device that joined with the PIN. **Share switch** = host control that makes
its phone's files visible to the session.

## 4. Key user flows
1. **Start a session (host)** — open app → server address prefilled → "Create your PIN" (6–32 chars) → home.
2. **Join (member)** — open app/link → "Join with PIN" → home shows "Shared by <host>".
3. **Share this phone (host, Android app)** — Home → *Share this phone* → grant "All files access" once
   → foreground notification "Sharing your phone" → members see the host's Photos/Videos/Audio/Files.
   *Stop sharing* hides them instantly.
4. **Watch a video** — tap → player starts (direct / smart streaming / converting) with seek, resume,
   subtitles, background audio, picture-in-picture.
5. **End session (host)** — Settings/More → *End session* → every device is logged out instantly, PIN
   deleted, sharing off → front page asks for a new PIN.
6. **Leave (member)** — *Log out* signs out only this device.

## 5. Functional requirements
### 5.1 Sessions & security
- FR-1 First visitor creates the PIN (6–32 chars); becomes owner. Second setup attempt is rejected.
- FR-2 Members join with the PIN; no approval step. Wrong PIN: 8 tries / 10 min per client IP; global
  lock 15 min after 30 failures / 10 min.
- FR-3 Owner can change the PIN (optionally signing out all others), remove devices, end the session.
- FR-4 Ending the session revokes all devices immediately (live clients are told over WebSocket).
- FR-5 Sessions: web = HttpOnly/Secure/SameSite cookie; apps = bearer token in secure storage
  (Keychain/Keystore). Only SHA-256 of tokens is stored on the server; PIN stored as scrypt hash.

### 5.2 Host sharing (Android app only)
- FR-10 Share switch on Home (host only). Requires "All files access" (Android 11+) or storage permission.
- FR-11 While on, a foreground service runs a read-only file server on the host phone (LAN, token-gated)
  and reports address + storage to the server every 20 s.
- FR-12 Server indexes the host's files and streams them through itself; nothing is copied or stored.
- FR-13 Host and server must be on the same Wi-Fi; members can be anywhere.
- FR-14 Stop sharing / ending the session / host offline > 60 s → host files disappear for everyone.

### 5.3 Library & browsing
- FR-20 Tabs: Home, Photos, Videos, Audio, More (Files, Folders, Search, Devices, Settings). ≤5 tabs.
- FR-21 Home: greeting, host + share state, counts per type, Continue watching, Recently added.
- FR-22 Photos: 3–6 column grid, full-screen viewer with swipe, pinch-zoom, double-tap zoom, info, download.
- FR-23 Videos: grid with thumbnails and progress; Audio: list + persistent mini player + lock-screen controls.
- FR-24 Files: list with type icons; text preview in-app; other docs open with the system viewer.
- FR-25 Folders: breadcrumb browsing of the host phone's folders.
- FR-26 Search: by name with type filters; recent searches; never a blank screen.
- FR-27 File info: name, size, type, modified, folder, duration, codecs, resolution.

### 5.4 Playback
- FR-30 Direct play when the device supports the file; otherwise HLS: repackage (copy H.264) or convert
  (hardware encoder first, software fallback). One conversion at a time; a second gets a friendly "busy".
- FR-31 Seek anywhere; resume position per device; "Start over".
- FR-32 Subtitles (SRT/ASS/VTT, embedded or side-car) as selectable tracks.
- FR-33 Audio continues in background with lock-screen/notification controls; video supports fullscreen
  and picture-in-picture.

### 5.5 Status
- FR-40 Settings shows server (uptime, load, temperature, RAM, battery via Termux:API, storage) and host
  phone (battery, storage used/free, sharing state). Host battery/storage are hidden if the host is not a phone.
- FR-41 Connection indicator; automatic reconnect with backoff; lists refresh after reconnect.

## 6. Non-functional requirements
- NFR-1 Performance: app cold start < 2 s on a mid phone; lists virtualised (FlashList); thumbnails lazy.
- NFR-2 Server budget: 4 GB RAM phone; ffmpeg paused when far ahead of the player; no background transcoding.
- NFR-3 No server cache: thumbnails/subtitles generated in memory; HLS segments deleted after use.
- NFR-4 Reliability: runit supervision (auto-restart), Termux:Boot auto-start, wake lock, MIUI battery exemptions.
- NFR-5 Accessibility: contrast ≥ 4.5:1 (both themes), touch targets ≥ 48 dp, labelled icon buttons,
  reduced motion and large text supported (see `docs/DESIGN.md` checklist).
- NFR-6 Privacy: LAN-only direct access; public access only through the ngrok HTTPS tunnel; no analytics.

## 7. Platforms and distribution
| | Android app | iOS app | Web |
|---|---|---|---|
| Build | GitHub Actions → signed APK (GitHub Release) | GitHub Actions (macOS) → unsigned IPA artifact | served by the server |
| Host sharing | ✅ | ❌ (iOS limitation) | ❌ |
| Install | download APK, allow "unknown apps" | needs Apple signing (Developer account or sideload tool) | ngrok URL / LAN URL |

## 8. Success criteria (acceptance)
- A1 Host Android shares → iPhone plays an MKV from the host phone with seeking and subtitles.
- A2 Host ends session → iPhone and web are logged out within 2 s.
- A3 Server survives reboot (auto-start) and crash (restart < 10 s).
- A4 All screens pass the design pre-delivery checklist in light and dark mode.

## 9. Risks & constraints
- ngrok free plan: monthly data/request caps; first browser visit shows ngrok's warning page.
- Host must be on the same Wi-Fi as the server for sharing.
- iOS installation requires Apple signing.
- Android OEM battery managers may stop the host's sharing service; the app asks for battery exemption.
