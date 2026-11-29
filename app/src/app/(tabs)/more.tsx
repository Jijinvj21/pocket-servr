import { router, type Href } from 'expo-router';
import { ChevronRight, FileText, Folder, LogOut, Search, Settings } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Card, Pressy, ScreenHeader } from '@/components/ui';
import { confirmDisconnect } from '@/lib/disconnect';
import { useBottomInset } from '@/lib/layout';
import { useSession } from '@/lib/session';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

const ITEMS: { href: Href; label: string; sub: string; icon: typeof Folder }[] = [
  { href: '/files', label: 'Files', sub: 'PDFs, text and other documents', icon: FileText },
  { href: { pathname: '/folders', params: { path: '' } }, label: 'Folders', sub: 'Browse the host phone’s folders', icon: Folder },
  { href: '/search', label: 'Search', sub: 'Find any file by name', icon: Search },
  { href: '/settings', label: 'Settings', sub: 'Theme, host phone status', icon: Settings },
];

export default function More() {
  const { colors } = useTheme();
  const bottom = useBottomInset();
  const name = useSession((s) => s.info?.name || s.host?.name);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
      <ScreenHeader title="More" />
      <View style={styles.list}>
        {ITEMS.map((it) => (
          <Pressy key={it.label} onPress={() => router.push(it.href)} accessibilityLabel={it.label} style={styles.row}>
            <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}><it.icon size={20} color={colors.text} /></View>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyStrong">{it.label}</AppText>
              <AppText variant="caption" muted>{it.sub}</AppText>
            </View>
            <ChevronRight size={20} color={colors.textMuted} />
          </Pressy>
        ))}
      </View>
      <View style={{ paddingHorizontal: space.lg, marginTop: space.xl }}>
        <Card onPress={confirmDisconnect} accessibilityLabel="Disconnect" style={styles.danger}>
          <LogOut size={20} color={colors.text} />
          <View style={{ flex: 1 }}>
            <AppText variant="bodyStrong">Disconnect</AppText>
            <AppText variant="caption" muted>Leave {name || 'the host'}</AppText>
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
