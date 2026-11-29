export type Kind = 'image' | 'video' | 'audio' | 'document' | 'other';
export type MediaFile = { id: number; name: string; kind: Kind; ext: string; size: number; mtime: number; root: number; dir: string; position?: number; duration?: number; at?: number };
export type Device = { id: string; name: string; platform: string; role: 'owner' | 'member'; status: string; createdAt: number; lastSeen: number | null; lastIp: string | null };
export type Storage = { total: number; free: number };
export type Battery = { level: number; charging: boolean; at?: number };
export type ServerInfo = { id: string; name: string; version: string; pinSet: boolean; needsSetup: boolean };
export type Status = {
  server: { id: string; name: string; version: string; ip: string; uptime: number };
  load: number[];
  memory: { total: number; free: number };
  temperature: number | null;
  battery: (Battery & { plugged?: string; temperature?: number }) | null;
  storage: (Storage & { name: string })[];
  streams: { active: number; transcoding: number; sessions: number };
  scan: { running: boolean; lastAt: number; lastMs: number; files: number };
  library: { byKind: Partial<Record<Kind, { count: number; bytes: number }>>; roots: { index: number; name: string }[] };
  online: string[];
  host: null | {
    id: string; name: string; platform: string; mobile: boolean; online: boolean; battery: Battery | null;
    agent: { online: boolean; sharing: boolean; phone: string | null; storage: Storage | null };
  };
};
export type Subtitle = { id: string; lang: string; label: string; default: boolean; url: string };
export type PlayPlan = {
  mode: 'direct' | 'remux' | 'transcode'; url: string; masterUrl?: string; session?: string; duration: number;
  subtitles: Subtitle[]; resume: number; encoder?: string | null;
};
export type Probe = {
  container: string; duration: number; bitrate: number | null;
  video: null | { codec: string; profile: string; width: number; height: number; fps: number };
  audio: { index: number; codec: string; channels: number; lang: string }[];
  subtitles: { index: number; codec: string; lang: string }[];
};
