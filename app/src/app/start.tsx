import { router } from 'expo-router';
import { QrCode, Server, Settings } from 'lucide-react-native';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HostShare } from '../../modules/host-share';
import { AppText, Card, IconButton } from '@/components/ui';
import { useSession } from '@/lib/session';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

/** Xender-style start: be the Host (share this phone) or Join (scan the host's code). */
export default function Start() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const canHost = HostShare.available;
  return (
    <ScrollView contentContainerStyle={[styles.wrap, { paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl }]}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <AppText variant="title">Pocket Media</AppText>
          <AppText muted>Share and watch on the same Wi-Fi. No server, no upload.</AppText>
        </View>
        <IconButton icon={Settings} label="Settings" onPress={() => router.push('/settings')} filled />
      </View>

      <Card onPress={canHost ? () => useSession.getState().setMode('host') : undefined} accessibilityLabel="Host: share this phone" style={[styles.choice, !canHost && { opacity: 0.5 }]}>
        <View style={[styles.icon, { backgroundColor: colors.accent }]}><Server size={32} color={colors.onAccent} /></View>
        <AppText variant="heading">Host</AppText>
        <AppText muted>{canHost
          ? 'Share this phone’s photos, videos, music and files. Others scan your code to join.'
          : Platform.OS === 'ios' ? 'iPhones can’t host (iOS doesn’t let apps share files in the background). Use Join.' : 'Hosting is not available on this device.'}</AppText>
      </Card>

      <Card onPress={() => router.push('/scan')} accessibilityLabel="Join: scan the host's code" style={styles.choice}>
        <View style={[styles.icon, { backgroundColor: colors.surfaceMuted, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border }]}><QrCode size={32} color={colors.text} /></View>
        <AppText variant="heading">Join</AppText>
        <AppText muted>Scan the code on the host phone to browse, watch and download its files.</AppText>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, paddingHorizontal: space.lg, gap: space.lg, maxWidth: 560, width: '100%', alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.lg },
  choice: { gap: space.sm, padding: space.xl },
  icon: { width: 64, height: 64, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
});
