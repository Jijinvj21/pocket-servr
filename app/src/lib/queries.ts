import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from './api';
import { useSession } from './session';
import type { Device, MediaFile, Probe } from './types';

type Page = { items: MediaFile[]; more: boolean };
const PAGE = 60;

export function useFiles(kind: string, sort = 'recent', q = '') {
  const epoch = useSession((s) => s.epoch);
  return useInfiniteQuery({
    queryKey: ['files', kind, sort, q, epoch],
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) =>
      api<Page>(`/files?${new URLSearchParams({ kind, sort, q, limit: String(PAGE), offset: String(pageParam) })}`, { signal }),
    getNextPageParam: (last, pages) => (last.more ? pages.length * PAGE : undefined),
  });
}

export const flatFiles = (data?: { pages: Page[] }) => data?.pages.flatMap((p) => p.items) ?? [];

export function useFolder(root: number, path: string) {
  const epoch = useSession((s) => s.epoch);
  return useQuery({
    queryKey: ['folder', root, path, epoch],
    queryFn: () => api<{ root: number; path: string; rootName: string; dirs: { path: string; name: string }[]; files: MediaFile[] }>(
      `/folders?root=${root}&path=${encodeURIComponent(path)}`),
  });
}

export function useRecent(type: 'played' | 'opened') {
  const epoch = useSession((s) => s.epoch);
  return useQuery({ queryKey: ['recent', type, epoch], queryFn: () => api<{ items: MediaFile[] }>(`/recent?type=${type}&limit=12`) });
}

export function useFile(id: number) {
  return useQuery({ queryKey: ['file', id], queryFn: () => api<{ file: MediaFile; info: Probe | null }>(`/files/${id}`) });
}

export function useDevices(enabled: boolean) {
  return useQuery({ queryKey: ['devices'], enabled, queryFn: () => api<{ devices: Device[] }>('/devices') });
}
