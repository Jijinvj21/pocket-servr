import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ArrowLeft, KeyRound, Laptop, Share2, Smartphone, Trash2 } from 'lucide-react-native';
import { Alert, ScrollView, Share, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { AppText, Button, Card, IconButton, ScreenHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { fmtAgo } from '@/lib/format';
import { useBottomInset } from '@/lib/layout';
import { useDevices } from '@/lib/queries';
import { useSession } from '@/lib/session';
import type { Device } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

export default function Devices() {
  const { colors } = useTheme();
  const bottom = useBottomInset(false);
  const me = useSession((s) => s.me);
  const online = new Set(useSession((s) => s.status?.online) ?? []);
  const owner = me?.role === 'owner';
  const qc = useQueryClient();
  const devices = useDevices(owner);
  const invite = useQuery({ queryKey: ['invite'], enabled: owner, queryFn: () => api<{ url: string; qr: string }>('/invite') });
  const list: Device[] = owner ? devices.data?.devices ?? [] : me ? [me] : [];

  const remove = (d: Device) => Alert.alert(`Remove “${d.name}”?`, 'It is logged out right away. It can join again with the PIN.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => { await api(`/devices/${d.id}`, { method: 'DELETE' }).catch(() => {}); qc.invalidateQueries({ queryKey: ['devices'] }); } },
  ]);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottom }}>
      <ScreenHeader title="Devices" subtitle={owner ? 'Who is in this session' : 'This device'} left={<IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />} />
      <View style={styles.body}>
        {owner && (
          <Card style={styles.invite}>
            <View style={{ flex: 1, gap: space.sm }}>
              <View style={styles.row}><KeyRound size={20} color={colors.accent} /><AppText variant="heading">Invite someone</AppText></View>
              <AppText muted>They scan the code or open the link, then type your PIN.</AppText>
              {invite.data && <AppText variant="caption" muted selectable>{invite.data.url}</AppText>}
              <Button title="Share link" icon={Share2} variant="secondary" disabled={!invite.data} onPress={() => invite.data && Share.share({ message: invite.data.url })} />
            </View>
            {invite.data && (
              <View style={styles.qr} accessible accessibilityLabel="QR code with the server address">
                <SvgXml xml={invite.data.qr} width={144} height={144} />
              </View>
            )}
          </Card>
        )}
        <Card style={{ padding: 0 }}>
          {list.map((d, i) => {
            const Icon = d.platform === 'windows' || d.platform === 'mac' || d.platform === 'linux' ? Laptop : Smartphone;
            const on = online.has(d.id);
            return (
              <View key={d.id} style={[styles.device, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
                <View style={[styles.devIcon, { backgroundColor: colors.accentSoft }]}>
                  <Icon size={20} color={colors.accent} />
                  <View style={[styles.presence, { backgroundColor: on ? colors.success : colors.textMuted, borderColor: colors.surface }]} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyStrong" numberOfLines={1}>{d.name}{d.id === me?.id ? '  ·  this device' : ''}</AppText>
                  <AppText variant="caption" muted>{d.role === 'owner' ? 'Host' : 'Member'} · {on ? 'online now' : `seen ${fmtAgo(d.lastSeen)}`}</AppText>
                </View>
                {owner && d.role !== 'owner' && <IconButton icon={Trash2} label={`Remove ${d.name}`} color={colors.danger} size={20} onPress={() => remove(d)} />}
              </View>
            );
          })}
        </Card>
        {!owner && <AppText variant="caption" muted center>Only the host can manage devices and the PIN.</AppText>}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: space.lg, gap: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  invite: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, alignItems: 'center' },
  qr: { backgroundColor: '#FFFFFF', padding: space.sm, borderRadius: radius.md },
  device: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg },
  devIcon: { width: 44, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  presence: { position: 'absolute', right: -2, top: -2, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
});
