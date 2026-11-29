# Pocket Media

Turn an old Android phone into an always-on personal media server. Start a session with a PIN, share a
phone's photos, videos and files live (nothing uploaded), and watch from the Android app, the iOS app
or any browser.

- **Server** — `server/` (Node + Express, FFmpeg, runs in Termux on the server phone)
- **App** — `app/` (Expo / React Native, Android + iOS, built by GitHub Actions)
- **Docs** — [PRD](docs/PRD.md) · [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md) ·
  [App](docs/APP.md) · [Server install](docs/SERVER-INSTALL.md)
- **Download** — [Android APK](https://github.com/Jijinvj21/pocket-servr/releases/tag/android-latest) ·
  [iOS (unsigned)](https://github.com/Jijinvj21/pocket-servr/releases/tag/ios-latest) · web: the server’s ngrok URL

## Quick start (server phone, Termux)
```sh
pkg install nodejs-lts ffmpeg openssl-tool termux-services termux-api bun git
cd server && bun install && bun run build
sv-enable pms          # runit service, see docs/SERVER-INSTALL.md
pms status
```

## App builds
Every push to `main` builds the Android APK (attached to the `latest` GitHub Release) and an unsigned
iOS IPA (workflow artifact). Package manager: **bun**.

## Security model
PIN-protected sessions (scrypt, rate-limited), per-device tokens, LAN-only direct access, public access
only through the HTTPS tunnel, read-only host sharing, no server-side media cache.
