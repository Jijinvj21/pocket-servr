import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { create } from 'zustand';
import { absUrl, api, authHeaders } from '@/lib/api';
import { caps } from '@/lib/caps';
import { cleanName } from '@/lib/format';
import type { MediaFile, PlayPlan } from '@/lib/types';

let player: AudioPlayer | null = null;
let modeSet = false;

type AudioState = {
  queue: MediaFile[];
  index: number;
  playing: boolean;
  position: number;
  duration: number;
  loading: boolean;
  error: string | null;
  current: () => MediaFile | null;
  playQueue: (items: MediaFile[], index: number) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (t: number) => void;
  stop: () => void;
};

function ensurePlayer(): AudioPlayer {
  if (player) return player;
  player = createAudioPlayer(null, { updateInterval: 500 });
  player.addListener('playbackStatusUpdate', (st) => {
    useAudio.setState({ playing: st.playing, position: st.currentTime, duration: st.duration || useAudio.getState().duration });
    if (st.didJustFinish) useAudio.getState().next();
  });
  return player;
}

async function load(index: number) {
  const { queue } = useAudio.getState();
  const file = queue[index];
  if (!file) return;
  useAudio.setState({ index, loading: true, error: null, position: 0, duration: 0 });
  try {
    if (!modeSet) {
      await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' });
      modeSet = true;
    }
    const plan = await api<PlayPlan>(`/files/${file.id}/play`, { method: 'POST', body: { caps } });
    const p = ensurePlayer();
    p.replace({ uri: absUrl(plan.url), headers: authHeaders() });
    p.play();
    // Lock-screen / notification controls (also required on Android for long background playback).
    p.setActiveForLockScreen(true, { title: cleanName(file.name), artist: 'Pocket Media' });
    useAudio.setState({ loading: false, duration: plan.duration || 0 });
  } catch (e: any) {
    useAudio.setState({ loading: false, error: e?.status === 503 ? 'Server busy - try again' : 'Can’t play this file' });
  }
}

export const useAudio = create<AudioState>((set, get) => ({
  queue: [],
  index: -1,
  playing: false,
  position: 0,
  duration: 0,
  loading: false,
  error: null,
  current: () => get().queue[get().index] ?? null,
  playQueue: (items, index) => { set({ queue: items }); load(index); },
  toggle: () => { if (!player) return; if (player.playing) player.pause(); else player.play(); },
  next: () => { const { index, queue } = get(); if (index < queue.length - 1) load(index + 1); },
  prev: () => {
    if (player && player.currentTime > 3) { player.seekTo(0); return; }
    const { index } = get();
    if (index > 0) load(index - 1);
  },
  seek: (t) => { player?.seekTo(t); },
  stop: () => {
    player?.pause();
    player?.setActiveForLockScreen(false);
    set({ queue: [], index: -1, playing: false, position: 0, duration: 0 });
  },
}));
