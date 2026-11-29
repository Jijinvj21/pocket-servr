# Pocket Media

Xender-style phone-to-phone media sharing. Open the app and pick **Host** or **Join**:

- **Host** (Android): shares this phone's photos, videos, music and files and shows a QR code.
- **Join** (iPhone or Android): scan the code to browse, watch, listen to and download the host's files.

Both phones only need to be on the same Wi-Fi (or one phone's hotspot). There is no server, no account
and no upload: files stay on the host and stream straight from it.

- **App**: `app/` (Expo / React Native, Android + iOS, built by GitHub Actions, package manager **bun**)
- **Docs**: [PRD](docs/PRD.md) · [Architecture](docs/ARCHITECTURE.md) · [Design](docs/DESIGN.md) · [App](docs/APP.md)
- **Download**: [Android APK](https://github.com/Jijinvj21/pocket-servr/releases/download/android-latest/PocketMedia.apk) ·
  [iOS (unsigned IPA, needs sideloading)](https://github.com/Jijinvj21/pocket-servr/releases/tag/ios-latest)

## App builds
Every push to `main` builds the Android APK (GitHub Release `android-latest`) and an unsigned iOS IPA
(`ios-latest`).

## Security model
- A random session key is created each time the host taps **Start hosting**, and it travels only in the QR code.
- Stopping hosting invalidates the key: everyone is disconnected and old codes stop working.
- The host answers only devices on the local network, gives read-only access, and keeps files inside shared
  storage (`Android/` and hidden folders are never shared).

## Legacy server
`server/` is the earlier design: a Node media server running in Termux on a dedicated phone, with PIN
sessions and HLS transcoding. The app no longer needs it. See [server install](docs/SERVER-INSTALL.md).
