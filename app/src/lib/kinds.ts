import type { Kind } from './types';

const KINDS: Record<Exclude<Kind, 'other'>, string> = {
  image: 'jpg jpeg png gif webp heic heif avif bmp',
  video: 'mp4 m4v mov mkv avi webm ts m2ts mts 3gp flv wmv mpg mpeg ogv vob',
  audio: 'mp3 m4a aac flac wav ogg oga opus wma alac aiff aif ape',
  document: 'pdf txt md csv json xml html htm doc docx xls xlsx ppt pptx odt ods odp rtf epub srt vtt ass log',
};
const EXT = new Map(Object.entries(KINDS).flatMap(([k, list]) => list.split(' ').map((e) => [e, k as Kind])));
export const kindOf = (ext: string): Kind => EXT.get(ext) ?? 'other';
