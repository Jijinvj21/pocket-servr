export type Kind = 'image' | 'video' | 'audio' | 'document' | 'other';
/** A file on the host phone. `id` is its path relative to the host's storage. */
export type MediaFile = { id: string; name: string; kind: Kind; ext: string; size: number; mtime: number; dir: string; position?: number; duration?: number };
export type Battery = { level: number; charging: boolean };
export type HostInfo = { name: string; platform: string; storage: { total: number; free: number }; battery: Battery | null; clients: number };
export type HostConn = { base: string; key: string; name: string };
