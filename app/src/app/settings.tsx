import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ArrowLeft, BatteryCharging, BatteryMedium, LogOut, Moon, Smartphone, Users } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button, Card, IconButton, ProgressBar, ScreenHeader, Segmented, StatTile } from '@/components/ui';
import { fmtBytes } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useTheme, type ThemePref } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { confirmDisconnect } from '@/lib/disconnect';

export default function Settings() {
  const { colors, pref, setPref } = useTheme();
  const mode = useSession((s) => s.mode);
  const info = useSession((s) => s.info);
  const host = useSession((s) => s.host);
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space.xxxl }}>
      <ScreenHeader title="Settings" left={<IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />} />
      <View style={styles.body}>
        <Section title="Appearance" icon={Moon}>
          <Segmented<ThemePref> value={pref} onChange={setPref} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Section>

        {mode === 'client' && host && (
          <Section title={info?.name || host.name || 'Host phone'} icon={Smartphone}>
            <View style={styles.grid}>
              <StatTile icon={info?.battery?.charging ? BatteryCharging : BatteryMedium} label="Battery" value={info?.battery ? `${info.battery.level}%${info.battery.charging ? ' · charging' : ''}` : '–'} />
              <StatTile icon={Users} label="Connected phones" value={String(info?.clients ?? '–')} />
            </View>
            {info?.storage && (
              <View style={{ gap: space.sm }}>
                <View style={styles.between}>
                  <AppText variant="captionStrong">Host storage</AppText>
                  <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>{fmtBytes(info.storage.total - info.storage.free)} used · {fmtBytes(info.storage.free)} free</AppText>
                </View>
                <ProgressBar value={1 - info.storage.free / info.storage.total} height={8} />
              </View>
            )}
            <AppText variant="caption" muted selectable>{host.base}</AppText>
            <Button title="Disconnect" variant="danger" icon={LogOut} onPress={confirmDisconnect} />
          </Section>
        )}

        <Card style={{ gap: space.xs }}>
          <AppText variant="bodyStrong">Pocket Media {Constants.expoConfig?.version ?? '1.0.0'}</AppText>
          <AppText variant="caption" muted>Phone-to-phone on the same Wi-Fi. Nothing is uploaded; files stay on the host phone.</AppText>
        </Card>
      </View>
    </ScrollView>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: typeof Moon; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Card style={{ gap: space.md }}>
      <View style={styles.row}><Icon size={20} color={colors.text} /><AppText variant="heading">{title}</AppText></View>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.lg, gap: space.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, flexWrap: 'wrap' },
});
