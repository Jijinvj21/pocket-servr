# Pocket Media app (Android + iOS)

Expo SDK 58 · React Native 0.88 (new architecture) · TypeScript · expo-router · bun.

## Install
**Android** — open <https://github.com/Jijinvj21/pocket-servr/releases/tag/android-latest> on the phone,
download `PocketMedia.apk`, open it and allow "Install unknown apps" for your browser/file manager once.
New builds install over the old one (same signing key).

**iPhone** — the `ios-latest` release contains an **unsigned** IPA. Apple only installs signed apps, so
sign it with your Apple ID (a sideload tool such as AltStore/Sideloadly, re-signed every 7 days with a free
account) or with an Apple Developer account. iPhones can join and watch; they cannot be the host (iOS does not let
apps keep serving files in the background). Without the app, a phone camera can open the host's QR code to reach a
simple browse-and-download page.

## First start
The app asks: **Host** or **Join**. Both phones must be on the same Wi-Fi, or one can turn on its hotspot.

## Host: share this phone (Android)
1. **Allow file access**: on Android 11+ the "All files access" settings screen, on Android 10 the storage permission.
2. **Start hosting**: allow notifications (Android 13+) and, once, the battery-optimisation exemption.
3. A QR code appears. A "Hosting" notification with **Stop hosting** stays visible while sharing.
4. Connected phones, battery and storage show on the host screen.

**Stop hosting** ends the session: clients are disconnected and the old QR stops working.

## Join (iPhone or Android)
Tap **Join** and scan the host's QR code. You then get the host's library: Home, Photos, Videos, Audio, Files,
Folders and Search. **More → Disconnect** leaves.

## Features
- **Photos**: grid and a swipe viewer with pinch and double-tap zoom.
- **Videos**: the VLC player plays MKV/HEVC/AC3 directly. It has instant seeking, audio and subtitle track choice,
  full screen, and resume.
- **Audio**: queue, mini player and lock-screen controls.
- **Files**: text preview, Download, and Open with.
- **Folders**, **Search**, and **Download** on every file. Photos and videos go to the gallery; other files go to
  the share sheet.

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
- `android.yml`: bun install → typecheck → prebuild → `gradlew assembleRelease` (arm64-v8a, armeabi-v7a)
  → release `android-latest`. Optional own signing key: repo secrets `ANDROID_KEYSTORE_BASE64`,
  `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` (otherwise the stable React Native template debug key).
- `ios.yml` — bun install → prebuild → pod install → unsigned `xcodebuild` → release `ios-latest`.
