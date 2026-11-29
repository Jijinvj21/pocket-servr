import { Image } from 'expo-image';
import { router } from 'expo-router';
import { File as FileIcon, FileText, Film, Image as ImageIcon, Info, Music, Play } from 'lucide-react-native';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { thumbSource } from '@/lib/api';
import { cleanName, fmtBytes, fmtDate, fmtDuration } from '@/lib/format';
import type { Kind, MediaFile } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { iconSize, motion, radius, space } from '@/theme/tokens';
import { AppText, IconButton, ProgressBar, Pressy } from './ui';

export const KIND_ICON: Record<Kind, typeof FileIcon> = { image: ImageIcon, video: Film, audio: Music, document: FileText, other: FileIcon };

/** Staggered entry for the first items only (motion budget), honouring Reduce Motion. */
export const enter = (index: number) =>
  FadeInDown.duration(motion.enter).delay(Math.min(index, motion.maxStagger) * motion.stagger).springify().damping(18).reduceMotion(ReduceMotion.System);

export const Thumb = memo(function Thumb({ file, style, iconSizePx = 28 }: { file: MediaFile; style?: object; iconSizePx?: number }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const Icon = KIND_ICON[file.kind];
  const hasThumb = (file.kind === 'image' || file.kind === 'video' || file.kind === 'audio') && !failed;
  return (
    <View style={[{ backgroundColor: colors.surfaceMuted, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }, style]}>
      <Icon size={iconSizePx} color={colors.textMuted} strokeWidth={2} />
      {hasThumb && (
        <Image source={thumbSource(file)} style={StyleSheet.absoluteFill} contentFit="cover" transition={200}
          recyclingKey={String(file.id)} cachePolicy="memory-disk" onError={() => setFailed(true)} accessibilityIgnoresInvertColors />
      )}
    </View>
  );
});

export const PhotoTile = memo(function PhotoTile({ file, size, index, onPress }: { file: MediaFile; size: number; index: number; onPress: (f: MediaFile) => void }) {
  return (
    <Animated.View entering={enter(index)}>
      <Pressy onPress={() => onPress(file)} accessibilityLabel={`Photo ${file.name}`} style={{ padding: 1 }}>
        <Thumb file={file} style={{ width: size - 2, height: size - 2, borderRadius: space.xs }} />
      </Pressy>
    </Animated.View>
  );
});

export const VideoTile = memo(function VideoTile({ file, width, index, onPress, progress }: { file: MediaFile; width: number; index: number; onPress: (f: MediaFile) => void; progress?: number }) {
  const { colors } = useTheme();
  return (
    <Animated.View entering={enter(index)} style={{ width, padding: space.sm }}>
      <Pressy onPress={() => onPress(file)} accessibilityLabel={`Video ${cleanName(file.name)}`}>
        <View>
          <Thumb file={file} style={{ width: width - space.lg, aspectRatio: 16 / 9, borderRadius: radius.sm }} />
          <View style={[styles.play, { backgroundColor: colors.scrim }]}><Play size={iconSize.sm} color="#fff" fill="#fff" /></View>
          {!!progress && progress > 0 && <View style={styles.progress}><ProgressBar value={progress} height={3} track="rgba(255,255,255,0.3)" /></View>}
        </View>
        <AppText variant="captionStrong" numberOfLines={2} style={{ marginTop: space.sm }}>{cleanName(file.name)}</AppText>
        <AppText variant="caption" muted>{[file.duration ? fmtDuration(file.duration) : null, fmtBytes(file.size)].filter(Boolean).join(' · ')}</AppText>
      </Pressy>
    </Animated.View>
  );
});

export const FileRow = memo(function FileRow({ file, index, onPress, active }: { file: MediaFile; index: number; onPress: (f: MediaFile) => void; active?: boolean }) {
  const { colors } = useTheme();
  const Icon = KIND_ICON[file.kind];
  const media = file.kind === 'audio' || file.kind === 'video';
  return (
    <Animated.View entering={enter(index)}>
      <View style={[styles.row, active && { backgroundColor: colors.accentSoft }]}>
        <Pressy onPress={() => onPress(file)} accessibilityLabel={file.name} style={styles.rowMain}>
          {file.kind === 'document' || file.kind === 'other'
            ? <View style={[styles.rowIcon, { backgroundColor: colors.accentSoft }]}><Icon size={iconSize.md} color={colors.accent} /></View>
            : <Thumb file={file} style={styles.rowIcon} iconSizePx={iconSize.md} />}
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong" numberOfLines={1}>{media ? cleanName(file.name) : file.name}</AppText>
            <AppText variant="caption" muted numberOfLines={1}>{file.ext.toUpperCase()} · {fmtBytes(file.size)} · {fmtDate(file.mtime)}</AppText>
          </View>
        </Pressy>
        <IconButton icon={Info} label={`Details for ${file.name}`} size={iconSize.md} color={colors.textMuted}
          onPress={() => router.push({ pathname: '/info/[id]', params: { id: String(file.id) } })} />
      </View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  play: { position: 'absolute', left: space.sm, bottom: space.sm, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  progress: { position: 'absolute', left: space.sm + 36, right: space.sm, bottom: space.sm + 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: space.lg, paddingRight: space.xs, borderRadius: radius.sm },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 64 },
  rowIcon: { width: 48, height: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
