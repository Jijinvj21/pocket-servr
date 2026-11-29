// SQLite via Node's built-in node:sqlite (no native npm modules on Android).
import crypto from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR } from './config.js';

export const db = new DatabaseSync(path.join(DATA_DIR, 'pms.db'));

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  platform TEXT,
  role TEXT NOT NULL DEFAULT 'member',      -- owner | member
  status TEXT NOT NULL DEFAULT 'pending',   -- pending | approved
  token_hash TEXT UNIQUE NOT NULL,
  created_at INTEGER NOT NULL,
  last_seen INTEGER,
  last_ip TEXT,
  user_agent TEXT
);

CREATE TABLE IF NOT EXISTS files (
  id INTEGER PRIMARY KEY,
  root INTEGER NOT NULL,
  rel TEXT NOT NULL,
  dir TEXT NOT NULL,
  name TEXT NOT NULL,
  ext TEXT NOT NULL,
  kind TEXT NOT NULL,                       -- image | video | audio | document | other
  size INTEGER NOT NULL,
  mtime INTEGER NOT NULL,
  gen INTEGER NOT NULL,
  UNIQUE (root, rel)
);
CREATE INDEX IF NOT EXISTS files_dir ON files (root, dir);
CREATE INDEX IF NOT EXISTS files_kind ON files (kind, mtime DESC);

CREATE TABLE IF NOT EXISTS dirs (
  root INTEGER NOT NULL,
  rel TEXT NOT NULL,
  parent TEXT NOT NULL,
  name TEXT NOT NULL,
  gen INTEGER NOT NULL,
  PRIMARY KEY (root, rel)
);
CREATE INDEX IF NOT EXISTS dirs_parent ON dirs (root, parent);

CREATE TABLE IF NOT EXISTS probes (
  file_id INTEGER PRIMARY KEY REFERENCES files (id) ON DELETE CASCADE,
  mtime INTEGER NOT NULL,
  data TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS keyframes (
  file_id INTEGER PRIMARY KEY REFERENCES files (id) ON DELETE CASCADE,
  mtime INTEGER NOT NULL,
  data BLOB NOT NULL
);

CREATE TABLE IF NOT EXISTS activity (
  device_id TEXT NOT NULL REFERENCES devices (id) ON DELETE CASCADE,
  file_id INTEGER NOT NULL REFERENCES files (id) ON DELETE CASCADE,
  opened_at INTEGER NOT NULL,
  played_at INTEGER,
  position REAL NOT NULL DEFAULT 0,
  duration REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (device_id, file_id)
);
CREATE INDEX IF NOT EXISTS activity_opened ON activity (device_id, opened_at DESC);
CREATE INDEX IF NOT EXISTS activity_played ON activity (device_id, played_at DESC);
`);

const getMeta = db.prepare('SELECT value FROM meta WHERE key = ?');
const setMeta = db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value');

export function meta(key, init) {
  const row = getMeta.get(key);
  if (row) return row.value;
  if (init === undefined) return null;
  const value = typeof init === 'function' ? init() : init;
  setMeta.run(key, value);
  return value;
}

export const SERVER_ID = meta('server_id', () => crypto.randomBytes(16).toString('hex'));

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
