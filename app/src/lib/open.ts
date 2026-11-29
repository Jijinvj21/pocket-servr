import { router } from 'expo-router';
import { create } from 'zustand';
import { useAudio } from '@/player/audio';
import type { MediaFile } from './types';

/** Photos handed to the full-screen viewer (keeps navigation params small). */
export const useViewer = create<{ items: MediaFile[]; index: number }>(() => ({ items: [], index: 0 }));

/** Open a file in the right place: viewer, player, audio queue or document preview. */
export function openFile(file: MediaFile, list: MediaFile[] = [file]) {
  if (file.kind === 'image') {
    const items = list.filter((f) => f.kind === 'image');
    useViewer.setState({ items, index: Math.max(0, items.findIndex((f) => f.id === file.id)) });
    router.push('/viewer');
  } else if (file.kind === 'video') {
    router.push({ pathname: '/player/[id]', params: { id: String(file.id) } });
  } else if (file.kind === 'audio') {
    const tracks = list.filter((f) => f.kind === 'audio');
    useAudio.getState().playQueue(tracks, Math.max(0, tracks.findIndex((f) => f.id === file.id)));
  } else {
    router.push({ pathname: '/doc/[id]', params: { id: String(file.id) } });
  }
}
