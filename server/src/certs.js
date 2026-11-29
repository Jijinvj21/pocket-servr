// Local certificate authority. Browsers only enable service workers / PWA install on
// HTTPS, and no public CA signs certificates for 192.168.x.x. So the server creates its
// own CA once (installed on each client one time) and re-issues the server certificate
// whenever the phone's Wi-Fi IP changes - clients keep trusting the same CA.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { DATA_DIR } from './config.js';
import { SERVER_ID } from './db.js';
import { run } from './media.js';

const DIR = path.join(DATA_DIR, 'certs');
fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
const f = (n) => path.join(DIR, n);

export function lanIp() {
  const ifaces = os.networkInterfaces();
  const order = ['wlan0', ...Object.keys(ifaces).filter((k) => k !== 'wlan0')];
  for (const name of order) {
    for (const a of ifaces[name] || []) {
      if (a.family === 'IPv4' && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)) return a.address;
    }
  }
  return '127.0.0.1';
}

async function openssl(args, input) {
  const r = await run('openssl', args, { timeout: 60_000 });
  if (r.code !== 0) throw new Error(`openssl ${args[0]} failed: ${r.err}`);
  return r.out;
}

async function ensureCa() {
  if (fs.existsSync(f('ca.key')) && fs.existsSync(f('ca.crt'))) return;
  await openssl(['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', f('ca.key')]);
  fs.chmodSync(f('ca.key'), 0o600);
  await openssl(['req', '-x509', '-new', '-key', f('ca.key'), '-sha256', '-days', '3650',
    '-subj', `/O=Pocket Media Server/CN=Pocket Media Server CA ${SERVER_ID.slice(0, 8)}`,
    '-addext', 'basicConstraints=critical,CA:TRUE,pathlen:0',
    '-addext', 'keyUsage=critical,keyCertSign,cRLSign',
    '-addext', 'subjectKeyIdentifier=hash',
    '-out', f('ca.crt')]);
}

async function issueLeaf(ip) {
  await openssl(['ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', f('server.key.new')]);
  fs.chmodSync(f('server.key.new'), 0o600);
  await openssl(['req', '-new', '-key', f('server.key.new'), '-subj', `/CN=${ip}`, '-out', f('server.csr')]);
  fs.writeFileSync(f('server.ext'), [
    'basicConstraints=critical,CA:FALSE',
    'keyUsage=critical,digitalSignature',
    'extendedKeyUsage=serverAuth',
    `subjectAltName=IP:${ip},IP:127.0.0.1,DNS:localhost`,
    'subjectKeyIdentifier=hash',
    'authorityKeyIdentifier=keyid',
  ].join('\n'));
  // 800 days: within Apple's 825-day limit for TLS server certificates.
  await openssl(['x509', '-req', '-in', f('server.csr'), '-CA', f('ca.crt'), '-CAkey', f('ca.key'),
    '-set_serial', '0x' + crypto.randomBytes(12).toString('hex'), '-sha256', '-days', '800',
    '-extfile', f('server.ext'), '-out', f('server.crt.new')]);
  fs.renameSync(f('server.key.new'), f('server.key'));
  fs.renameSync(f('server.crt.new'), f('server.crt'));
  for (const n of ['server.csr', 'server.ext']) fs.rmSync(f(n), { force: true });
  fs.writeFileSync(f('server.json'), JSON.stringify({ ip, issuedAt: Date.now() }));
}

/** Returns { key, cert, ca, ip, changed } - re-issues the leaf when the IP changed or it nears expiry. */
export async function ensureCerts(ip = lanIp()) {
  await ensureCa();
  let changed = false;
  let info = {};
  try { info = JSON.parse(fs.readFileSync(f('server.json'), 'utf8')); } catch {}
  let expiring = true;
  try { expiring = new crypto.X509Certificate(fs.readFileSync(f('server.crt'))).validToDate < new Date(Date.now() + 30 * 864e5); } catch {}
  if (info.ip !== ip || expiring) {
    await issueLeaf(ip);
    changed = true;
    console.log(`[certs] issued server certificate for ${ip}`);
  }
  return { key: fs.readFileSync(f('server.key')), cert: fs.readFileSync(f('server.crt')), ca: fs.readFileSync(f('ca.crt')), ip, changed };
}

export const caPem = () => fs.readFileSync(f('ca.crt'));
export const caFingerprint = () => new crypto.X509Certificate(caPem()).fingerprint256;
