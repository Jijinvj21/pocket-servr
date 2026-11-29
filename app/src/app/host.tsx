import * as Battery from 'expo-battery';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { BatteryCharging, BatteryMedium, FolderLock, HardDrive, LogOut, Power, Settings, Smartphone, Users, Wifi } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, ScrollView, StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { HostShare, type HostClient, type HostSession } from '../../modules/host-share';
import { AppText, Button, Card, IconButton, ProgressBar, ScreenHeader, StatTile } from '@/components/ui';
import { fmtAgo, fmtBytes } from '@/lib/format';
import { deviceName } from '@/lib/join';
import { useSession } from '@/lib/session';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

/** Host mode: this phone shares its own files directly with phones on the same Wi-Fi. */
export default function Host() {
  const { colors } = useTheme();
  const [session, setSession] = useState<HostSession | null>(HostShare.session());
  const [ip, setIp] = useState<string | null>(HostShare.wifiAddress());
  const [access, setAccess] = useState(HostShare.hasFileAccess());
  const [clients, setClients] = useState<HostClient[]>([]);
  const [battery, setBattery] = useState<{ level: number; charging: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const storage = HostShare.storage();

  const refresh = useCallback(() => {
    setAccess(HostShare.hasFileAccess());
    setIp(HostShare.wifiAddress());
    setSession(HostShare.isRunning() ? HostShare.session() : null);
    setClients(HostShare.clients());
  }, []);
  useEffect(() => {
    const t = setInterval(refresh, 3000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => { clearInterval(t); sub.remove(); };
  }, [refresh]);
  useEffect(() => {
    const read = async () => {
      const [level, state] = await Promise.all([Battery.getBatteryLevelAsync(), Battery.getBatteryStateAsync()]);
      setBattery(level >= 0 ? { level: Math.round(level * 100), charging: state === Battery.BatteryState.CHARGING || state === Battery.BatteryState.FULL } : null);
    };
    read().catch(() => {});
    const a = Battery.addBatteryLevelListener(() => read().catch(() => {}));
    const b = Battery.addBatteryStateListener(() => read().catch(() => {}));
    return () => { a.remove(); b.remove(); };
  }, []);

  const askAccess = async () => {
    if (Number(Platform.Version) >= 30) HostShare.requestFileAccess();
    else setAccess((await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE)) === PermissionsAndroid.RESULTS.GRANTED);
  };

  const start = async () => {
    setError(null);
    if (!ip) return setError('Connect this phone to Wi-Fi (or turn on its hotspot) first.');
    if (Number(Platform.Version) >= 33) await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never).catch(() => {});
    if (!HostShare.isIgnoringBatteryOptimizations() && !(await SecureStore.getItemAsync('pms.askedBattery'))) {
      await SecureStore.setItemAsync('pms.askedBattery', '1');
      HostShare.requestIgnoreBatteryOptimizations();
    }
    setSession(HostShare.start(deviceName()));
  };
  const stop = () => { HostShare.stop(); setSession(null); setClients([]); };
  const leave = () => { stop(); useSession.getState().setMode(null); };

  const joinUrl = session && ip ? `http://${ip}:${session.port}/join?k=${session.key}` : null;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: space.xxxl }}>
      <ScreenHeader title="Hosting" subtitle={session ? 'Sharing this phone' : 'Not sharing yet'}
        right={<View style={styles.headRight}>
          <View style={[styles.badge, { backgroundColor: colors.accent }]}><AppText variant="captionStrong" color={colors.onAccent}>HOST</AppText></View>
          <IconButton icon={Settings} label="Settings" onPress={() => router.push('/settings')} filled />
        </View>} />

      <View style={styles.body}>
        {!access ? (
          <Card style={styles.card}>
            <AppText variant="heading">Allow file access</AppText>
            <AppText muted>Pocket Media needs to read this phone’s files to share them. Nothing is uploaded or changed.</AppText>
            <Button title="Allow file access" icon={FolderLock} onPress={askAccess} />
          </Card>
        ) : !session ? (
          <Card style={styles.card}>
            <AppText variant="heading">Share this phone</AppText>
            <AppText muted>Phones on the same Wi-Fi scan your code and can browse, watch and download your photos, videos, music and files.</AppText>
            <View style={styles.meta}><Wifi size={16} color={colors.textMuted} /><AppText variant="caption" muted>{ip ? `On Wi-Fi as ${ip}` : 'Not on Wi-Fi'}</AppText></View>
            {error && <AppText variant="caption">{error}</AppText>}
            <Button title="Start hosting" icon={Power} onPress={start} />
          </Card>
        ) : (
          <Card style={[styles.card, { alignItems: 'center' }]}>
            <AppText variant="heading" center>Scan to join</AppText>
            <AppText muted center>Open Pocket Media on the other phone, tap Join and scan this code.</AppText>
            {joinUrl && (
              <View style={styles.qr} accessible accessibilityLabel="QR code to join this phone">
                <QRCode value={joinUrl} size={232} color="#000000" backgroundColor="#FFFFFF" ecl="M" />
              </View>
            )}
            <AppText variant="caption" muted selectable center>{joinUrl}</AppText>
            <Button title="Stop hosting" variant="danger" icon={Power} onPress={stop} style={{ alignSelf: 'stretch' }} />
          </Card>
        )}

        <View style={styles.grid}>
          <StatTile icon={Users} label="Connected" value={`${clients.length} phone${clients.length === 1 ? '' : 's'}`} />
          <StatTile icon={battery?.charging ? BatteryCharging : BatteryMedium} label="Battery" value={battery ? `${battery.level}%${battery.charging ? ' · charging' : ''}` : '–'} />
        </View>
        {storage && (
          <Card style={{ gap: space.sm }}>
            <View style={styles.between}>
              <View style={styles.meta}><HardDrive size={16} color={colors.text} /><AppText variant="captionStrong">This phone’s storage</AppText></View>
              <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>{fmtBytes(storage.total - storage.free)} used · {fmtBytes(storage.free)} free</AppText>
            </View>
            <ProgressBar value={1 - storage.free / storage.total} height={8} />
          </Card>
        )}

        <Card style={{ padding: 0 }}>
          <AppText variant="heading" style={{ padding: space.lg, paddingBottom: space.sm }}>Connected phones</AppText>
          {clients.length === 0 ? (
            <AppText muted style={{ paddingHorizontal: space.lg, paddingBottom: space.lg }}>{session ? 'Nobody yet. They appear here when they open your files.' : 'Start hosting to let phones join.'}</AppText>
          ) : clients.map((c) => (
            <View key={c.ip} style={[styles.client, { borderTopColor: colors.border }]}>
              <View style={[styles.clientIcon, { backgroundColor: colors.surfaceMuted }]}><Smartphone size={20} color={colors.text} /></View>
              <View style={{ flex: 1 }}>
                <AppText variant="bodyStrong" numberOfLines={1}>{c.name}</AppText>
                <AppText variant="caption" muted>{c.platform === 'ios' ? 'iPhone' : c.platform === 'android' ? 'Android' : 'Browser'} · active {fmtAgo(c.lastSeen)}</AppText>
              </View>
            </View>
          ))}
        </Card>

        <Button title="Join another phone instead" icon={LogOut} variant="ghost" onPress={leave} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.lg, gap: space.lg },
  card: { gap: space.md, padding: space.xl },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: { paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, flexWrap: 'wrap' },
  qr: { backgroundColor: '#FFFFFF', padding: space.lg, borderRadius: radius.lg, marginVertical: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  client: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderTopWidth: StyleSheet.hairlineWidth },
  clientIcon: { width: 44, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
