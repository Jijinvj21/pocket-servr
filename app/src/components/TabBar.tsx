import type { BottomTabBarProps } from 'expo-router/tabs';
import * as Haptics from 'expo-haptics';
import { Ellipsis, Film, House, Image as ImageIcon, Music } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, space } from '@/theme/tokens';
import { MiniPlayer } from './MiniPlayer';
import { AppText } from './ui';

const ICONS = { index: House, photos: ImageIcon, videos: Film, audio: Music, more: Ellipsis } as const;
const LABELS = { index: 'Home', photos: 'Photos', videos: 'Videos', audio: 'Audio', more: 'More' } as const;
export const TAB_BAR_HEIGHT = 64;

/** Five tabs, active pill slides with a spring; mini player sits on top. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  const x = useSharedValue(0);
  const tabW = w / state.routes.length;
  useEffect(() => { x.value = withSpring(state.index * tabW, { ...motion.sheetSpring, reduceMotion: ReduceMotion.System }); }, [state.index, tabW, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View>
      <MiniPlayer bottom={TAB_BAR_HEIGHT + insets.bottom + space.sm} />
      <View onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={[styles.bar, { paddingBottom: insets.bottom, backgroundColor: colors.background, borderTopColor: colors.border }]}
        accessibilityRole="tablist">
        {w > 0 && <Animated.View style={[styles.pill, { width: tabW - space.xl, marginLeft: space.md, backgroundColor: colors.accentSoft }, pill]} />}
        {state.routes.map((route, i) => {
          const name = route.name as keyof typeof ICONS;
          const Icon = ICONS[name] ?? Ellipsis;
          const on = state.index === i;
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={LABELS[name]}
              onPress={() => {
                const ev = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !ev.defaultPrevented) { Haptics.selectionAsync().catch(() => {}); navigateToTab(route.key); }
              }}
              style={styles.tab}>
              <Icon size={22} color={on ? colors.accent : colors.textMuted} strokeWidth={on ? 2.4 : 2} />
              <AppText variant="caption" color={on ? colors.accent : colors.textMuted} numberOfLines={1}>{LABELS[name]}</AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, height: TAB_BAR_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pill: { position: 'absolute', top: space.sm, height: TAB_BAR_HEIGHT - space.lg, borderRadius: 16 },
});
