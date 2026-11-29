import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOutDown, ReduceMotion, SlideInDown } from 'react-native-reanimated';
import { cleanName, fmtDuration } from '@/lib/format';
import { useAudio } from '@/player/audio';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, radius, space } from '@/theme/tokens';
import { Thumb } from './media';
import { AppText, IconButton, ProgressBar } from './ui';

/** Persistent audio controls above the tab bar. */
export function MiniPlayer({ bottom }: { bottom: number }) {
  const { colors } = useTheme();
  const a = useAudio();
  const cur = a.queue[a.index];
  if (!cur) return null;
  return (
    <Animated.View
      entering={SlideInDown.springify().damping(motion.sheetSpring.damping).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(motion.exit).reduceMotion(ReduceMotion.System)}
      style={[styles.wrap, { bottom, backgroundColor: colors.surface, borderColor: colors.border }]}
    >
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
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.sm, right: space.sm, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingLeft: space.sm, paddingVertical: space.xs },
  art: { width: 44, height: 44, borderRadius: space.sm, marginRight: space.sm },
});
