# Pocket Media app (Android + iOS)

Expo SDK 58 · React Native 0.88 (new architecture) · TypeScript · expo-router · bun.

## Install
**Android** — open <https://github.com/Jijinvj21/pocket-servr/releases/tag/android-latest> on the phone,
download `PocketMedia.apk`, open it and allow "Install unknown apps" for your browser/file manager once.
New builds install over the old one (same signing key).

**iPhone** — the `ios-latest` release contains an **unsigned** IPA. Apple only installs signed apps, so
sign it with your Apple ID (a sideload tool such as AltStore/Sideloadly, re-signed every 7 days with a free
account) or with an Apple Developer account. Without signing, use the web app (ngrok link) in Safari and
"Add to Home Screen". iPhones can join and watch; they cannot be the host.

## First start
1. Server address is prefilled with the ngrok link (or use `https://<server-ip>:8443` on the same Wi-Fi
   after installing the server's certificate).
2. "Create your PIN" (first device = host) or "Join with PIN".

## Host: share this phone (Android)
Home → **Share this phone** →
1. **Allow file access** (Android 11+: "All files access" settings screen; Android 10: storage permission).
2. Allow notifications (Android 13+) and the battery-optimisation exemption when asked.
3. A notification "Sharing your phone" appears while sharing (with *Stop sharing*).
The phone must be on the **same Wi-Fi as the server**; members can be anywhere.

## Features
Photos (grid, swipe viewer, pinch/double-tap zoom), Videos (direct / smart streaming / converting, resume,
subtitles, picture-in-picture, background audio), Audio (queue, mini player, lock-screen controls),
Files (text preview, open/save via share sheet), Folders, Search (recent searches, type filters),
Devices (invite QR, remove), Settings (theme, server + host battery/storage, PIN, end session).

## Development
```sh
cd app
bun install
bunx tsc --noEmit          # typecheck
bunx expo-doctor           # config/dependency checks
bunx expo export --platform android --no-bytecode   # JS bundle check (Hermes runs in CI)
```
Native projects are generated in CI (`expo prebuild`); `android/` and `ios/` are not committed.

## CI (`.github/workflows`)
- `android.yml` — bun install → typecheck → prebuild → `gradlew assembleRelease` (arm64-v8a, armeabi-v7a)
  → release `android-latest`. Optional own signing key: repo secrets `ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (otherwise the stable React Native template debug key).
- `ios.yml` — bun install → prebuild → pod install → unsigned `xcodebuild` → release `ios-latest`.
