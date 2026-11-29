import { DownloadTask, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';
import { fileUrl } from './api';
import { fmtBytes } from './format';
import { showToast } from './toast';
import type { MediaFile } from './types';

const busy = new Set<string>();
const safeName = (f: MediaFile) => `${f.mtime}-${f.name.replace(/[^A-Za-z0-9._ ()-]/g, '_')}`;

/** Fetch the original from the server into this phone's cache, with progress in the toast. */
async function fetchToCache(file: MediaFile): Promise<File> {
  const dest = new File(Paths.cache, safeName(file));
  if (dest.exists && dest.size === file.size) return dest;
  const task = new DownloadTask(fileUrl(file.id), dest);
  const sub = task.addListener('progress', ({ bytesWritten, totalBytes }) => {
    const total = totalBytes > 0 ? totalBytes : file.size;
    showToast(`Downloading ${fmtBytes(bytesWritten)} of ${fmtBytes(total)}`, { progress: total ? bytesWritten / total : undefined, sticky: true });
  });
  try {
    const out = await task.downloadAsync();
    if (!out) throw new Error('download cancelled');
    return out;
  } finally { sub.remove(); task.release(); }
}

/** Download a host file to this phone: photos/videos go to the gallery, other files to the save sheet. */
export async function downloadFile(file: MediaFile) {
  if (busy.has(file.id)) return;
  busy.add(file.id);
  try {
    showToast('Starting download…', { sticky: true });
    const local = await fetchToCache(file);
    if (file.kind === 'image' || file.kind === 'video') {
      const perm = await MediaLibrary.requestPermissionsAsync(true);
      if (perm.granted) {
        await MediaLibrary.saveToLibraryAsync(local.uri);
        local.delete();
        showToast(file.kind === 'image' ? 'Saved to your photos' : 'Saved to your videos');
        return;
      }
    }
    showToast('Downloaded - choose where to save it');
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(local.uri, { dialogTitle: file.name });
  } catch {
    showToast('Download failed. Check the Wi-Fi and try again.');
  } finally { busy.delete(file.id); }
}

/** Open with another app (system share sheet). */
export async function shareFile(file: MediaFile) {
  try {
    const local = await fetchToCache(file);
    showToast('Ready');
    if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(local.uri, { dialogTitle: file.name });
  } catch { showToast('Couldn’t open the file. Try again.'); }
}
