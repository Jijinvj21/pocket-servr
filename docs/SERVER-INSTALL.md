# Installation & operations log

Everything runs on the old phone. The PC was only used as an SSH terminal.

## 1. Phone preparation (done over ADB, 2026-11-28)
- Removed 84 unused/bloat apps for user 0 (`pm uninstall -k --user 0 <pkg>`; restore with
  `cmd package install-existing --user 0 <pkg>`). Never remove `com.android.updater` on MIUI (boot loop).
- Termux background: `cmd deviceidle whitelist +com.termux`, `cmd appops set com.termux RUN_ANY_IN_BACKGROUND allow`,
  `cmd appops set com.termux 10008 allow` (MIUI autostart).
- SSH: `pkg install openssh`, PC key in `~/.ssh/authorized_keys`, port 8022.

## 2. Packages (Termux)
```sh
apt-get install -y nodejs-lts openssl-tool termux-services   # ffmpeg, python(-pillow) were already present
```
Removed (old NAS): `apt-get purge transmission minidlna samba`, deleted `~/nas-server` and its configs/caches.

## 3. Project
```sh
cd ~/pocket-servr/server
npm install                      # express, ws, qrcode (+ vite, react, tailwind, hls.js, pdfjs-dist, lucide-react)
python scripts/make-icons.py     # PWA icons + iOS splash screens
npm run build                    # builds web/dist on the phone (~6 s)
```
Config (created on first start): `~/.config/pms/config.json` — media roots, ports, cache size, encoder.

## 4. Service (24/7)
```sh
# runit service: $PREFIX/var/service/pms/{run,log/run}; logs in $PREFIX/var/log/sv/pms/current
sv-enable pms
sv-enable sshd                   # SSH is supervised too
termux-wake-lock
```
Start on phone boot: install `Download/Termux-Boot.apk` (F-Droid build, matches Termux), open it once.
It runs `~/.termux/boot/start-pms.sh` (wake lock + start all runit services).

## 5. Daily commands (Termux or `ssh redmi`)
```
pms status | pin | setpin <pin> | devices | revoke <id> | rescan | logs | restart
sv status pms sshd               # (SVDIR=$PREFIX/var/service in non-login shells)
```

## 6. Client setup (each device, once)
1. Same Wi-Fi as the server. Open `http://192.168.29.3:8088/` (or scan the QR from `pms pin` / Devices screen).
2. Download and install the certificate (steps for iPhone / Android / Windows are on that page).
3. Open `https://192.168.29.3:8443/` (or the public ngrok address, no certificate needed there), install the app
   (iPhone: Share → Add to Home Screen; Android/PC: Install app) and open it.
4. First device ever: "Create your PIN" -> becomes the owner. Everyone else: type the same PIN.

## 7. Acceptance tests (phases 7–8)
- Android: pair, browse photos, play the MKV movie (expect "Smart streaming"), seek, close, reopen → resumes.
- iPhone: same, plus subtitles (CC) on the Vishwanath movie; install to Home Screen, pair inside the app.
- Switch the Android client off → iPhone still plays; and vice versa.
- Switch both off for a while → `pms status` on the server is still up; each client reconnects on its own
  (the red "reconnecting" bar disappears and lists refresh).

## 8. Public access (ngrok, added 2026-11-28 at the owner's request)
- Supervised service `$PREFIX/var/service/ngrok/run`:
  `ngrok http https://localhost:8443 --url https://jointly-relaxing-sunfish.ngrok-free.app`
  (ngrok binary has `/etc/resolv.conf` patched to `/sdcard/resolv.c` for Android DNS; original `$PREFIX/bin/ngrok.orig`).
- Works from anywhere with a real HTTPS certificate (no CA install needed for this address).
- Security: everything except the login page needs a paired device; PIN attempts are rate-limited per real
  client IP (X-Forwarded-For is trusted only from the local ngrok agent). New devices still need owner approval.
- Free-plan limits: a one-time browser warning page (ERR_NGROK_6024, tap "Visit Site"), plus monthly data and
  request caps - streaming whole movies remotely can use them up; at home prefer https://192.168.29.3:8443.
- Stop public access: `SVDIR=$PREFIX/var/service sv down ngrok` (permanently: `sv-disable ngrok`).
