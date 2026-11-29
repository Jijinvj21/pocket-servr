import { router, type Href } from 'expo-router';
import { ChevronRight, FileText, Folder, LogOut, Search, Settings, Smartphone } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { enter } from '@/components/media';
import { AppText, Card, Pressy, ScreenHeader } from '@/components/ui';
import { useBottomInset } from '@/lib/layout';
import { confirmSignOut } from '@/lib/signout';
import { useSession } from '@/lib/session';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

const ITEMS: { href: Href; label: string; sub: string; icon: typeof Folder }[] = [
  { href: '/files', label: 'Files', sub: 'PDFs, text and other documents', icon: FileText },
  { href: { pathname: '/folders', params: { root: '0', path: '' } }, label: 'Folders', sub: 'Browse the shared phone’s folders', icon: Folder },
  { href: '/search', label: 'Search', sub: 'Find any file by name', icon: Search },
  { href: '/devices', label: 'Devices', sub: 'Who is in this session', icon: Smartphone },
  { href: '/settings', label: 'Settings', sub: 'Theme, server, PIN, storage', icon: Settings },
];

export default function More() {
  const { colors } = useTheme();
  const bottom = useBottomInset();
  const owner = useSession((s) => s.me?.role === 'owner');
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
      <ScreenHeader title="More" />
      <View style={styles.list}>
        {ITEMS.map((it, i) => (
          <Animated.View key={it.label} entering={enter(i)}>
            <Pressy onPress={() => router.push(it.href)} accessibilityLabel={it.label} style={styles.row}>
              <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}><it.icon size={20} color={colors.accent} /></View>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong">{it.label}</AppText>
                <AppText variant="caption" muted>{it.sub}</AppText>
              </View>
              <ChevronRight size={20} color={colors.textMuted} />
            </Pressy>
          </Animated.View>
        ))}
      </View>
      <View style={{ paddingHorizontal: space.lg, marginTop: space.xl }}>
        <Card onPress={() => confirmSignOut(owner)} accessibilityLabel={owner ? 'End session' : 'Log out'} style={styles.danger}>
          <LogOut size={20} color={colors.danger} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong" color={colors.danger}>{owner ? 'End session' : 'Log out'}</AppText>
            <AppText variant="caption" muted>{owner ? 'Logs out everyone and deletes the PIN' : 'Log out of this device'}</AppText>
          </View>
        </Card>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.sm, paddingVertical: space.md, minHeight: 64, borderRadius: radius.sm },
  icon: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  danger: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
