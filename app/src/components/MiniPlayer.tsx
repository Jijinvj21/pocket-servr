import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { cleanName, fmtDuration } from '@/lib/format';
import { useAudio } from '@/player/audio';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Glass } from './Glass';
import { Thumb } from './media';
import { AppText, IconButton, ProgressBar } from './ui';

/** Persistent audio controls above the tab bar. */
export function MiniPlayer({ bottom }: { bottom: number }) {
  const { colors } = useTheme();
  const a = useAudio();
  const cur = a.queue[a.index];
  if (!cur) return null;
  return (
    <Glass radius={radius.md} style={[styles.wrap, { bottom }]}>
      <View style={styles.row}>
        <Thumb file={cur} style={styles.art} iconSizePx={20} />
        <View style={{ flex: 1 }}>
          <AppText variant="captionStrong" numberOfLines={1}>{cleanName(cur.name)}</AppText>
          <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>
            {a.error ?? (a.loading ? 'Loading…' : `${fmtDuration(a.position) || '0:00'} / ${fmtDuration(a.duration) || '--:--'}`)}
          </AppText>
        </View>
        <IconButton icon={SkipBack} label="Previous track" onPress={a.prev} size={20} />
        <IconButton icon={a.playing ? Pause : Play} label={a.playing ? 'Pause' : 'Play'} onPress={a.toggle} color={colors.accent} filled />
        <IconButton icon={SkipForward} label="Next track" onPress={a.next} size={20} />
        <IconButton icon={X} label="Close player" onPress={a.stop} size={18} color={colors.textMuted} />
      </View>
      <ProgressBar value={a.duration ? a.position / a.duration : 0} height={2} />
    </Glass>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.lg, right: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.sm, paddingVertical: space.xs },
  art: { width: 44, height: 44, borderRadius: space.sm, marginRight: space.sm },
});
