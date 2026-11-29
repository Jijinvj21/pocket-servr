import { CircleCheck, FolderLock, Share2, Smartphone, Wifi } from 'lucide-react-native';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { HostShare } from '../../modules/host-share';
import { AppText, Button, Card } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { fmtBytes } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useTheme } from '@/theme/ThemeProvider';
import { iconSize, motion, radius, space } from '@/theme/tokens';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const model = () => String((Platform.constants as { Model?: string }).Model || 'Android phone');

/** Host only: share this phone's own files live (no upload). Android app only. */
export function HostShareCard() {
  const { colors } = useTheme();
  const agent = useSession((s) => s.status?.host?.agent);
  const scanning = useSession((s) => !!s.status?.scan.running);
  const [access, setAccess] = useState(HostShare.hasFileAccess());
  const [running, setRunning] = useState(HostShare.isRunning());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') { setAccess(HostShare.hasFileAccess()); setRunning(HostShare.isRunning()); }
    });
    return () => sub.remove();
  }, []);

  if (!HostShare.available) {
    return (
      <Card style={styles.card}>
        <Head icon={Smartphone} title="Share a phone" />
        <AppText muted>Sharing a phone’s files works in the Android app. iPhones can join and watch, but iOS doesn’t let apps share their files.</AppText>
      </Card>
    );
  }

  const sharing = running && !!agent?.sharing;
  const storage = HostShare.storage();

  const askAccess = async () => {
    setError(null);
    if (Number(Platform.Version) >= 30) HostShare.requestFileAccess();
    else {
      const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_EXTERNAL_STORAGE);
      setAccess(r === PermissionsAndroid.RESULTS.GRANTED);
    }
  };

  const start = async () => {
    setBusy(true); setError(null);
    try {
      if (Number(Platform.Version) >= 33) await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never).catch(() => {});
      // Ask for the battery exemption once (not on every tap); it keeps sharing alive with the screen off.
      if (!HostShare.isIgnoringBatteryOptimizations() && !(await SecureStore.getItemAsync('pms.askedBattery'))) {
        await SecureStore.setItemAsync('pms.askedBattery', '1');
        HostShare.requestIgnoreBatteryOptimizations();
      }
      const creds = await api<{ token: string; server: string; port: number }>('/host/agent');
      HostShare.start({ token: creds.token, server: creds.server, serverPort: creds.port, name: model() });
      setRunning(true);
      // The server accepts sharing once it has heard this phone's heartbeat (same Wi-Fi needed).
      for (let i = 0; i < 12; i++) {
        try { await api('/host/share', { method: 'POST', body: { on: true } }); return; }
        catch (e) { if (!(e instanceof ApiError) || e.code !== 'host_not_set_up') throw e; await sleep(1000); }
      }
      HostShare.stop(); setRunning(false);
      setError('The server can’t reach this phone. Connect this phone to the same Wi-Fi as the server and try again.');
    } catch {
      setError('Couldn’t start sharing. Check your connection and try again.');
    } finally { setBusy(false); }
  };

  const stop = async () => {
    setBusy(true);
    try { await api('/host/share', { method: 'POST', body: { on: false } }); } catch {}
    HostShare.stop(); setRunning(false); setBusy(false);
  };

  return (
    <Card style={styles.card}>
      <Head icon={Share2} title="Share this phone" right={sharing ? <Live color={colors.success} /> : null} />
      {!access ? (
        <>
          <AppText muted>Let everyone in this session open this phone’s photos, videos and files. Nothing is uploaded. First, allow Pocket Media to read your files.</AppText>
          <Button title="Allow file access" icon={FolderLock} onPress={askAccess} />
        </>
      ) : (
        <>
          <AppText muted>{sharing
            ? scanning ? 'Indexing your files… they appear for everyone in a few seconds.' : 'Everyone in this session can open this phone’s files right now, straight from the phone.'
            : 'Let everyone in this session open this phone’s photos, videos and files. Nothing is uploaded or copied.'}</AppText>
          {storage && (
            <View style={styles.meta}>
              <Smartphone size={iconSize.sm} color={colors.textMuted} />
              <AppText variant="caption" muted>{fmtBytes(storage.total - storage.free)} used · {fmtBytes(storage.free)} free</AppText>
              <Wifi size={iconSize.sm} color={colors.textMuted} style={{ marginLeft: space.sm }} />
              <AppText variant="caption" muted>same Wi-Fi as the server</AppText>
            </View>
          )}
          {error && <AppText variant="caption" color={colors.danger}>{error}</AppText>}
          <Button title={sharing ? 'Stop sharing' : 'Share this phone'} variant={sharing ? 'danger' : 'primary'} icon={sharing ? undefined : Share2} loading={busy} onPress={sharing ? stop : start} />
        </>
      )}
    </Card>
  );
}

function Head({ icon: Icon, title, right }: { icon: typeof Share2; title: string; right?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.head}>
      <View style={[styles.headIcon, { backgroundColor: colors.accentSoft }]}><Icon size={iconSize.md} color={colors.accent} /></View>
      <AppText variant="heading" style={{ flex: 1 }}>{title}</AppText>
      {right}
    </View>
  );
}

function Live({ color }: { color: string }) {
  return (
    <Animated.View entering={FadeIn.duration(motion.enter).reduceMotion(ReduceMotion.System)} style={styles.live} accessibilityLabel="Sharing is on">
      <CircleCheck size={iconSize.sm} color={color} />
      <AppText variant="captionStrong" color={color}>Sharing</AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  headIcon: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' },
  live: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
