import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Glass } from './Glass';
import { AppText, ProgressBar } from './ui';

export function Toast() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast((s) => s.toast);
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={[styles.wrap, { top: insets.top + space.sm }]}>
      <Glass radius={radius.md} style={styles.box}>
        <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ gap: space.sm }}>
          <AppText variant="captionStrong" numberOfLines={2}>{toast.text}</AppText>
          {toast.progress != null && <ProgressBar value={toast.progress} height={3} />}
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.lg, right: space.lg, alignItems: 'center', zIndex: 100 },
  box: { maxWidth: 480, width: '100%', paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.md, gap: space.sm },
});
