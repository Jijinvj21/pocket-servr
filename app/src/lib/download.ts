import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { authHeaders, rawUrl } from './api';
import type { MediaFile } from './types';

/** Download a shared file to this device's cache, then open the system share sheet (save / open with). */
export async function shareFile(file: MediaFile) {
  const dest = new File(Paths.cache, `${file.id}-${file.name.replace(/[^A-Za-z0-9._ ()-]/g, '_')}`);
  if (!dest.exists) await File.downloadFileAsync(rawUrl(file.id), dest, { headers: authHeaders(), idempotent: true });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(dest.uri, { dialogTitle: file.name });
}
