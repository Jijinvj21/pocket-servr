// Media index: incremental scan of the configured roots into SQLite, plus queries.
// Files are always addressed by numeric id; paths from clients are never trusted.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { db } from './db.js';
import { agent, agentFileUrl, agentList } from './remote.js';

const KINDS = {
  image: 'jpg jpeg png gif webp heic heif avif bmp tif tiff',
  video: 'mp4 m4v mov mkv avi webm ts m2ts mts 3gp flv wmv mpg mpeg ogv vob',
  audio: 'mp3 m4a aac flac wav ogg oga opus wma alac aiff aif ape',
  document: 'pdf txt md csv json xml html htm doc docx xls xlsx ppt pptx odt ods odp rtf epub srt vtt ass log',
};
const EXT_KIND = new Map(Object.entries(KINDS).flatMap(([k, list]) => list.split(' ').map((e) => [e, k])));
export const kindOf = (ext) => EXT_KIND.get(ext) || 'other';

const q = {
  upsertFile: db.prepare(`INSERT INTO files (root, rel, dir, name, ext, kind, size, mtime, gen)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (root, rel) DO UPDATE SET size = excluded.size, mtime = excluded.mtime,
      kind = excluded.kind, gen = excluded.gen`),
  upsertDir: db.prepare(`INSERT INTO dirs (root, rel, parent, name, gen) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (root, rel) DO UPDATE SET gen = excluded.gen`),
  dropFiles: db.prepare('DELETE FROM files WHERE gen <> ?'),
  dropDirs: db.prepare('DELETE FROM dirs WHERE gen <> ?'),
  byId: db.prepare('SELECT * FROM files WHERE id = ?'),
  counts: db.prepare('SELECT kind, COUNT(*) AS n, SUM(size) AS bytes FROM files GROUP BY kind'),
  subdirs: db.prepare('SELECT rel, name FROM dirs WHERE root = ? AND parent = ? ORDER BY name COLLATE NOCASE'),
  dirFiles: db.prepare('SELECT * FROM files WHERE root = ? AND dir = ? ORDER BY name COLLATE NOCASE'),
  dirExists: db.prepare('SELECT 1 FROM dirs WHERE root = ? AND rel = ?'),
  siblings: db.prepare(`SELECT * FROM files WHERE root = ? AND dir = ? AND kind = 'document'
    AND ext IN ('srt', 'vtt', 'ass') AND name LIKE ? ESCAPE '\\'`),
};

export const scanState = { running: false, lastAt: 0, lastMs: 0, files: 0, error: null };
let scanning = null;

export function scan(onChange = () => {}) {
  if (scanning) return scanning;
  scanning = (async () => {
    const started = Date.now();
    const gen = started;
    let n = 0;
    scanState.running = true;
    onChange();
    db.exec('BEGIN');
    const step = () => {
      if (++n % 400 === 0) { db.exec('COMMIT'); db.exec('BEGIN'); }
    };
    const walk = async (rootIdx, rootPath, rel) => {
      let dir;
      try { dir = await fs.promises.opendir(rel ? path.join(rootPath, rel) : rootPath); } catch { return; }
      for await (const ent of dir) {
        if (ent.name.startsWith('.')) continue;            // hidden files, .thumbnails, .trash
        const childRel = rel ? `${rel}/${ent.name}` : ent.name;
        if (ent.isDirectory()) {
          q.upsertDir.run(rootIdx, childRel, rel, ent.name, gen);
          await walk(rootIdx, rootPath, childRel);
        } else if (ent.isFile()) {                        // symlinks are never followed
          let st;
          try { st = await fs.promises.stat(path.join(rootPath, childRel)); } catch { continue; }
          const ext = path.extname(ent.name).slice(1).toLowerCase();
          q.upsertFile.run(rootIdx, childRel, rel, ent.name, ext, kindOf(ext), st.size, Math.floor(st.mtimeMs), gen);
          step();
        }
      }
    };
    const indexRemote = async (rootIdx) => {
      let items;
      try { items = await agentList(); } catch (e) { console.warn('[scan] host phone list failed:', e.message); return; }
      const dirs = new Set();
      for (const [rel, size, mtime] of items) {
        const cut = rel.lastIndexOf('/');
        const dir = cut < 0 ? '' : rel.slice(0, cut);
        const name = rel.slice(cut + 1);
        for (let d = dir; d && !dirs.has(d); d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : '') {
          dirs.add(d);
          const c = d.lastIndexOf('/');
          q.upsertDir.run(rootIdx, d, c < 0 ? '' : d.slice(0, c), d.slice(c + 1), gen);
        }
        const ext = path.extname(name).slice(1).toLowerCase();
        q.upsertFile.run(rootIdx, rel, dir, name, ext, kindOf(ext), size, mtime, gen);
        step();
      }
    };
    try {
      for (const [i, root] of config.roots.entries()) {
        if (root.remote) { if (agent.online && agent.sharing) await indexRemote(i); continue; } // not shared / offline: hidden
        await walk(i, root.path, '');
      }
      q.dropFiles.run(gen);
      q.dropDirs.run(gen);
      db.exec('COMMIT');
      scanState.error = null;
    } catch (e) {
      db.exec('ROLLBACK');
      scanState.error = e.message;
      console.error('[scan] failed:', e);
    }
    Object.assign(scanState, { running: false, lastAt: Date.now(), lastMs: Date.now() - started, files: n });
    console.log(`[scan] ${n} files in ${scanState.lastMs} ms`);
    onChange();
  })().finally(() => { scanning = null; });
  return scanning;
}

// ---- path safety -------------------------------------------------------------

/** Resolve an indexed file to an absolute path that is guaranteed to be inside its root. */
export function resolveFile(id) {
  const file = q.byId.get(Number(id));
  if (!file) return null;
  const root = config.roots[file.root];
  if (!root) return null;
  if (root.remote) return agent.online && agent.sharing ? { file, abs: agentFileUrl(file.rel), remote: true } : null;
  let abs;
  try { abs = fs.realpathSync(path.join(root.path, file.rel)); } catch { return null; }
  if (abs !== root.path && !abs.startsWith(root.path + path.sep)) return null; // traversal / symlink escape
  return { file, abs };
}

/** Validate a client-supplied folder (root index + relative dir) against the index. */
export function validDir(root, rel) {
  if (!Number.isInteger(root) || !config.roots[root]) return false;
  if (rel === '') return true;
  if (rel.includes('\0') || rel.split('/').some((p) => p === '..' || p === '.' || p === '')) return false;
  return !!q.dirExists.get(root, rel);
}

// ---- queries -----------------------------------------------------------------

export const publicFile = (f) => f && ({
  id: f.id, name: f.name, kind: f.kind, ext: f.ext, size: f.size, mtime: f.mtime,
  root: f.root, dir: f.dir,
});

const SORTS = { recent: 'mtime DESC', name: 'name COLLATE NOCASE ASC', size: 'size DESC' };

export function listFiles({ kind, search, sort = 'recent', limit = 60, offset = 0 }) {
  const where = [];
  const args = [];
  if (kind && kind !== 'all') { where.push('kind = ?'); args.push(kind); }
  if (search) {
    where.push("name LIKE ? ESCAPE '\\'");
    args.push(`%${search.replace(/[\\%_]/g, (c) => '\\' + c)}%`);
  }
  const sql = `SELECT * FROM files ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY ${SORTS[sort] || SORTS.recent} LIMIT ? OFFSET ?`;
  const lim = Math.min(Math.max(Number(limit) || 60, 1), 200);
  const rows = db.prepare(sql).all(...args, lim + 1, Math.max(Number(offset) || 0, 0));
  return { items: rows.slice(0, lim).map(publicFile), more: rows.length > lim };
}

export function folder(root, rel) {
  return {
    root, path: rel, rootName: config.roots[root].name,
    dirs: q.subdirs.all(root, rel).map((d) => ({ path: d.rel, name: d.name })),
    files: q.dirFiles.all(root, rel).map(publicFile),
  };
}

export function libraryStats() {
  const byKind = Object.fromEntries(q.counts.all().map((r) => [r.kind, { count: r.n, bytes: r.bytes }]));
  return { byKind, roots: config.roots.map((r, i) => ({ index: i, name: r.name })) };
}

/** External subtitle files next to a video: "Movie.srt", "Movie.en.srt", ... */
export function sidecarSubtitles(file) {
  const stem = file.name.slice(0, file.name.length - file.ext.length - 1);
  const like = stem.replace(/[\\%_]/g, (c) => '\\' + c) + '%';
  return q.siblings.all(file.root, file.dir, like);
}

export const getFileRow = (id) => q.byId.get(Number(id));
