import { Platform } from 'react-native';

/** What the native players can decode. The server decides direct play / repackage / convert. */
export const caps = Platform.select({
  ios: { hls: 'native', h264: true, hevc: true, vp9: false, av1: false, aac: true, mp3: true, opus: false, flac: true, ac3: true, eac3: true, alac: true, hlsSubtitles: true },
  default: { hls: 'native', h264: true, hevc: false, vp9: true, av1: false, aac: true, mp3: true, opus: true, flac: true, ac3: false, eac3: false, alac: false, hlsSubtitles: true },
});
