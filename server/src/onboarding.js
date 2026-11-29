// Plain-HTTP setup page (port 8088). A new device can't trust the HTTPS app until the
// local CA is installed, so this page explains the one-time steps per platform.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function onboardingPage({ name, appUrl, fingerprint }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Set up ${esc(name)}</title>
<style>
:root{color-scheme:dark light;--bg:#0b0d12;--card:#151924;--fg:#e8ebf2;--mut:#98a0b3;--acc:#7c5cff}
@media(prefers-color-scheme:light){:root{--bg:#f4f5f9;--card:#fff;--fg:#151924;--mut:#5b6275}}
*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--fg);padding:24px 16px env(safe-area-inset-bottom)}
main{max-width:640px;margin:auto}h1{font-size:26px;margin:8px 0 4px}p{color:var(--mut);margin:4px 0 16px}
.card{background:var(--card);border-radius:18px;padding:18px 20px;margin:14px 0;box-shadow:0 1px 3px #0002}
h2{font-size:17px;margin:0 0 8px}ol{margin:0;padding-left:20px}li{margin:6px 0}
a.btn{display:block;text-align:center;background:var(--acc);color:#fff;text-decoration:none;font-weight:600;padding:14px;border-radius:14px;margin:10px 0}
a.ghost{background:transparent;border:1.5px solid var(--acc);color:var(--acc)}
code{font-size:12px;word-break:break-all;color:var(--mut)}b{color:var(--fg)}
details summary{cursor:pointer;font-weight:600;font-size:17px}
</style></head><body><main>
<h1>${esc(name)}</h1>
<p>One-time setup for this device. It lets your browser trust this home server over HTTPS, which is required to install the app and to stream securely.</p>
<div class="card"><h2>Step 1 &middot; Download the certificate</h2>
<a class="btn" href="/ca.crt">Download certificate</a>
<code>SHA-256: ${esc(fingerprint)}</code></div>
<div class="card"><details open><summary>iPhone / iPad (Safari)</summary><ol>
<li>Tap <b>Download certificate</b> above, then <b>Allow</b>. You will see "Profile Downloaded".</li>
<li>Open <b>Settings</b> &rarr; <b>Profile Downloaded</b> (top of Settings) &rarr; <b>Install</b> &rarr; enter passcode &rarr; <b>Install</b>.</li>
<li>Open <b>Settings &rarr; General &rarr; About &rarr; Certificate Trust Settings</b> and switch on <b>Pocket Media Server CA</b>.</li>
<li>Come back to Safari and tap <b>Open the app</b> below. To install it: Share button &rarr; <b>Add to Home Screen</b>. Pair from inside the installed app.</li>
</ol></details></div>
<div class="card"><details><summary>Android (Chrome)</summary><ol>
<li>Tap <b>Download certificate</b>.</li>
<li>Open <b>Settings &rarr; Security &rarr; More security settings &rarr; Encryption &amp; credentials &rarr; Install a certificate &rarr; CA certificate</b> (names vary by brand; search Settings for "CA certificate"), choose <b>Install anyway</b> and pick the downloaded file.</li>
<li>Tap <b>Open the app</b>. Chrome will offer <b>Install app</b> (or menu &rarr; Add to Home screen).</li>
</ol></details></div>
<div class="card"><details><summary>Windows PC</summary><ol>
<li>Download the certificate and open it &rarr; <b>Install Certificate</b> &rarr; <b>Current User</b> &rarr; <b>Place all certificates in the following store</b> &rarr; <b>Trusted Root Certification Authorities</b> &rarr; Finish.</li>
<li>Restart the browser, open the app and use the install icon in the address bar.</li>
</ol></details></div>
<div class="card"><h2>Step 2 &middot; Open and pair</h2>
<a class="btn ghost" href="${esc(appUrl)}">Open the app</a>
<p>You will be asked for the 6-digit pairing PIN shown by the server owner.</p></div>
</main></body></html>`;
}
