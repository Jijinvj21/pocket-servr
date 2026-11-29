import type { BottomTabBarProps } from 'expo-router/tabs';
import * as Haptics from 'expo-haptics';
import { Ellipsis, Film, House, Image as ImageIcon, Music } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Glass } from './Glass';
import { MiniPlayer } from './MiniPlayer';
import { AppText } from './ui';

const ICONS = { index: House, photos: ImageIcon, videos: Film, audio: Music, more: Ellipsis } as const;
const LABELS = { index: 'Home', photos: 'Photos', videos: 'Videos', audio: 'Audio', more: 'More' } as const;
export const TAB_BAR_HEIGHT = 64;

/** Five tabs, active pill slides with a spring; mini player sits on top. */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.float} pointerEvents="box-none">
      <MiniPlayer bottom={TAB_BAR_HEIGHT + insets.bottom + space.lg} />
      <Glass radius={TAB_BAR_HEIGHT / 2} style={[styles.bar, { marginBottom: insets.bottom + space.sm }]}>
        <View style={styles.row} accessibilityRole="tablist">
        {state.routes.map((route, i) => {
          if ((descriptors[route.key]?.options as { href?: unknown } | undefined)?.href === null) return null; // not a tab for this role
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
              <View style={[styles.pill, on && { backgroundColor: colors.accentSoft }]}>
                <Icon size={22} color={on ? colors.text : colors.textMuted} strokeWidth={on ? 2.4 : 2} />
              </View>
              <AppText variant="caption" color={on ? colors.text : colors.textMuted} numberOfLines={1}>{LABELS[name]}</AppText>
            </Pressable>
          );
        })}
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  float: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bar: { marginHorizontal: space.lg },
  row: { flexDirection: 'row' },
  tab: { flex: 1, height: TAB_BAR_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pill: { paddingHorizontal: space.lg, paddingVertical: 2, borderRadius: radius.pill },
});
