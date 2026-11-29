import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Activity, ArrowLeft, BatteryCharging, BatteryMedium, Cpu, HardDrive, KeyRound, LogOut, MemoryStick, Moon, Server, Smartphone, Thermometer } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { AppText, Button, Card, IconButton, ProgressBar, ScreenHeader, Segmented, StatTile } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { fmtAgo, fmtBytes } from '@/lib/format';
import { useBottomInset } from '@/lib/layout';
import { useSession } from '@/lib/session';
import type { Battery } from '@/lib/types';
import { useTheme, type ThemePref } from '@/theme/ThemeProvider';
import { radius, space, touch, type } from '@/theme/tokens';
import { confirmSignOut } from '@/lib/signout';

const batt = (b: Battery | null | undefined) => (b ? `${Math.round(b.level)}%${b.charging ? ' · charging' : ''}` : null);
const uptime = (ms: number) => { const h = Math.floor(ms / 3.6e6); return h >= 24 ? `${Math.floor(h / 24)} d ${h % 24} h` : `${h} h ${Math.floor((ms % 3.6e6) / 6e4)} min`; };

export default function Settings() {
  const { colors, pref, setPref } = useTheme();
  const bottom = useBottomInset(false);
  const s = useSession((x) => x.status);
  const me = useSession((x) => x.me);
  const server = useSession((x) => x.server);
  const owner = me?.role === 'owner';
  const disk = s?.storage[0];
  const host = s?.host;
  const hostStore = host?.agent.storage;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
      <ScreenHeader title="Settings" left={<IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />} />
      <View style={styles.body}>
        <Section title="Appearance" icon={Moon}>
          <Segmented<ThemePref> value={pref} onChange={setPref} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Section>

        <Section title={s?.server.name || 'Server'} icon={Server}>
          <View style={styles.grid}>
            <StatTile icon={s?.battery?.charging ? BatteryCharging : BatteryMedium} label="Server battery" value={batt(s?.battery) ?? 'needs Termux:API'} />
            <StatTile icon={Activity} label="Uptime" value={s ? uptime(s.server.uptime) : '–'} />
            <StatTile icon={Cpu} label="Load" value={s ? String(s.load[0]) : '–'} />
            <StatTile icon={Thermometer} label="Temperature" value={s?.temperature ? `${Math.round(s.temperature)} °C` : '–'} />
            <StatTile icon={MemoryStick} label="Free memory" value={s ? fmtBytes(s.memory.free) : '–'} />
            <StatTile icon={Activity} label="Streams" value={s ? `${s.streams.active}${s.streams.transcoding ? ` · ${s.streams.transcoding} converting` : ''}` : '–'} />
          </View>
          {disk && <Bar label="Server storage" free={disk.free} total={disk.total} />}
          <AppText variant="caption" muted>Last scan {fmtAgo(s?.scan.lastAt)} · v{s?.server.version}</AppText>
        </Section>

        {host?.mobile && (
          <Section title="Host phone" icon={Smartphone}>
            <View style={styles.grid}>
              <StatTile icon={Smartphone} label="Host" value={host.name} />
              <StatTile icon={host.battery?.charging ? BatteryCharging : BatteryMedium} label="Battery" value={batt(host.battery) ?? (host.platform === 'ios' ? 'not shared by iOS' : host.online ? 'waiting…' : 'offline')} />
              <StatTile icon={HardDrive} label="Sharing" value={host.agent.sharing ? 'on' : 'off'} />
            </View>
            {hostStore ? <Bar label="Host storage" free={hostStore.free} total={hostStore.total} />
              : <AppText variant="caption" muted>Storage appears while the host shares its phone.</AppText>}
          </Section>
        )}

        {owner && <PinCard />}

        <Section title="Session" icon={LogOut}>
          <AppText muted>{me?.name} · {owner ? 'host' : 'member'}</AppText>
          {owner && <AppText variant="caption" muted>Ending the session logs out every device and deletes the PIN.</AppText>}
          <Button title={owner ? 'End session (log out everyone)' : 'Log out'} variant="danger" icon={LogOut} onPress={() => confirmSignOut(owner)} />
        </Section>

        <Section title="About" icon={Server}>
          <AppText variant="caption" muted selectable>Server: {server}</AppText>
          <AppText variant="caption" muted>App {Constants.expoConfig?.version ?? '1.0.0'}</AppText>
        </Section>
      </View>
    </ScrollView>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: typeof Server; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <Card style={{ gap: space.md }}>
      <View style={styles.row}><Icon size={20} color={colors.accent} /><AppText variant="heading">{title}</AppText></View>
      {children}
    </Card>
  );
}

function Bar({ label, free, total }: { label: string; free: number; total: number }) {
  return (
    <View style={{ gap: space.sm }}>
      <View style={styles.between}>
        <AppText variant="captionStrong">{label}</AppText>
        <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>{fmtBytes(total - free)} used · {fmtBytes(free)} free</AppText>
      </View>
      <ProgressBar value={1 - free / total} height={8} />
    </View>
  );
}

function PinCard() {
  const { colors } = useTheme();
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [others, setOthers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ bad?: boolean; text: string } | null>(null);
  const save = async () => {
    if (pin !== pin2) return setMsg({ bad: true, text: 'The two PINs don’t match.' });
    setBusy(true);
    try {
      const r = await api<{ signedOut: number }>('/pin', { method: 'POST', body: { pin, signOutOthers: others } });
      setMsg({ text: `PIN changed${r.signedOut ? ` · ${r.signedOut} device${r.signedOut > 1 ? 's' : ''} logged out` : ''}.` });
      setPin(''); setPin2(''); setOthers(false);
    } catch (e) { setMsg({ bad: true, text: e instanceof ApiError && e.code === 'pin_too_short' ? 'The PIN must be at least 6 characters.' : 'Couldn’t change the PIN.' }); }
    finally { setBusy(false); }
  };
  const input = [styles.input, type.body, { color: colors.text, backgroundColor: colors.surfaceMuted }];
  return (
    <Section title="Access PIN" icon={KeyRound}>
      <AppText variant="caption" muted>Everyone joins with this PIN. Devices already in stay in unless you log them out.</AppText>
      <TextInput value={pin} onChangeText={setPin} secureTextEntry placeholder="New PIN (6+ characters)" placeholderTextColor={colors.textMuted} maxLength={32} accessibilityLabel="New PIN" style={input} />
      <TextInput value={pin2} onChangeText={setPin2} secureTextEntry placeholder="Repeat new PIN" placeholderTextColor={colors.textMuted} maxLength={32} accessibilityLabel="Repeat new PIN" style={input} />
      <View style={styles.between}>
        <AppText>Log out all other devices</AppText>
        <Switch value={others} onValueChange={setOthers} trackColor={{ true: colors.accent }} accessibilityLabel="Log out all other devices" />
      </View>
      {msg && <AppText variant="caption" color={msg.bad ? colors.danger : colors.success}>{msg.text}</AppText>}
      <Button title="Save new PIN" loading={busy} disabled={pin.length < 6 || !pin2} onPress={save} />
    </Section>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.lg, gap: space.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  input: { minHeight: touch, borderRadius: radius.sm, paddingHorizontal: space.lg },
});
