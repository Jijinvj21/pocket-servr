import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { hostJson } from './api';
import { kindOf } from './kinds';
import { useSession } from './session';
import type { Kind, MediaFile } from './types';

export type Sort = 'recent' | 'name' | 'size';

/** The host phone's whole file list (one request), refreshed every minute while connected. */
export function useLibrary() {
  const base = useSession((s) => s.host?.base);
  const q = useQuery({
    queryKey: ['library', base],
    enabled: !!base,
    staleTime: 30_000,
    refetchInterval: 60_000,
    queryFn: async () => {
      const rows = await hostJson<[string, number, number][]>('/list', undefined, 60_000);
      return rows.map(([id, size, mtime]): MediaFile => {
        const cut = id.lastIndexOf('/');
        const name = id.slice(cut + 1);
        const dot = name.lastIndexOf('.');
        const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
        return { id, name, ext, kind: kindOf(ext), size, mtime, dir: cut < 0 ? '' : id.slice(0, cut) };
      });
    },
  });
  return q;
}

const sorters: Record<Sort, (a: MediaFile, b: MediaFile) => number> = {
  recent: (a, b) => b.mtime - a.mtime,
  name: (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  size: (a, b) => b.size - a.size,
};

export function useFiles(kind: Kind | 'all', sort: Sort = 'recent', search = '') {
  const lib = useLibrary();
  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (lib.data ?? []).filter((f) => (kind === 'all' || f.kind === kind) && (!q || f.name.toLowerCase().includes(q))).sort(sorters[sort]);
  }, [lib.data, kind, sort, search]);
  return { ...lib, items };
}

export function useFolder(path: string) {
  const lib = useLibrary();
  const data = useMemo(() => {
    const files = lib.data ?? [];
    const prefix = path ? `${path}/` : '';
    const dirs = new Set<string>();
    const here: MediaFile[] = [];
    for (const f of files) {
      if (f.dir === path) here.push(f);
      else if (f.dir.startsWith(prefix) || (!path && f.dir)) dirs.add(f.dir.slice(prefix.length).split('/')[0]);
    }
    return {
      dirs: [...dirs].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })).map((name) => ({ name, path: prefix + name })),
      files: here.sort(sorters.name),
    };
  }, [lib.data, path]);
  return { ...lib, data };
}

export function useStats() {
  const lib = useLibrary();
  return useMemo(() => {
    const by: Partial<Record<Kind, { count: number; bytes: number }>> = {};
    for (const f of lib.data ?? []) { const s = (by[f.kind] ??= { count: 0, bytes: 0 }); s.count++; s.bytes += f.size; }
    return by;
  }, [lib.data]);
}

export const findFile = (files: MediaFile[] | undefined, id: string) => files?.find((f) => f.id === id);
