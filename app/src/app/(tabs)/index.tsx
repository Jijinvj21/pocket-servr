import { router } from 'expo-router';
import { BatteryCharging, BatteryMedium, ChevronRight, Clock, FileText, Film, Folder, Image as ImageIcon, Music, Search } from 'lucide-react-native';
import { useMemo } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Thumb } from '@/components/media';
import { AppText, Card, EmptyState, IconButton, ProgressBar, Pressy, ScreenHeader, StatusDot } from '@/components/ui';
import { cleanName, fmtBytes, fmtDuration, greeting } from '@/lib/format';
import { recentIds, useHistory } from '@/lib/history';
import { useBottomInset } from '@/lib/layout';
import { useFiles, useStats } from '@/lib/library';
import { openFile } from '@/lib/open';
import { useSession } from '@/lib/session';
import type { Kind, MediaFile } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

const TILES: { kind: Kind; label: string; icon: typeof Film; href: '/photos' | '/videos' | '/audio' | '/files' }[] = [
  { kind: 'image', label: 'Photos', icon: ImageIcon, href: '/photos' },
  { kind: 'video', label: 'Videos', icon: Film, href: '/videos' },
  { kind: 'audio', label: 'Audio', icon: Music, href: '/audio' },
  { kind: 'document', label: 'Files', icon: FileText, href: '/files' },
];

/** Client home: the connected host phone's library. */
export default function Home() {
  const { colors } = useTheme();
  const bottom = useBottomInset();
  const host = useSession((s) => s.host);
  const info = useSession((s) => s.info);
  const conn = useSession((s) => s.conn);
  const all = useFiles('all', 'recent');
  const stats = useStats();
  useHistory((s) => s.entries); // re-render when history changes
  const recent = all.items.slice(0, 16);
  const continueWatching = useMemo(() => {
    if (!host || !all.data) return [];
    const byId = new Map(all.data.map((f) => [f.id, f]));
    return recentIds(host.base, true).filter((e) => e.duration && e.position < e.duration - 30)
      .map((e) => { const f = byId.get(e.id); return f ? { ...f, position: e.position, duration: e.duration } : null; })
      .filter(Boolean).slice(0, 12) as MediaFile[];
  }, [host, all.data]);

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottom }}
      refreshControl={<RefreshControl refreshing={all.isRefetching} onRefresh={() => { all.refetch(); }} tintColor={colors.text} />}>
      <ScreenHeader title={greeting()} subtitle={<StatusDot state={conn} />}
        right={<View style={styles.headRight}>
          <View style={[styles.badge, { borderColor: colors.text }]}><AppText variant="captionStrong">CLIENT</AppText></View>
          <IconButton icon={Search} label="Search" onPress={() => router.push('/search')} filled />
        </View>} />

      <View style={styles.section}>
        <Card style={{ gap: space.xs }}>
          <AppText variant="bodyStrong">Connected to {info?.name || host?.name || 'host'}</AppText>
          <View style={styles.meta}>
            {info?.battery && (<>{info.battery.charging ? <BatteryCharging size={14} color={colors.textMuted} /> : <BatteryMedium size={14} color={colors.textMuted} />}
              <AppText variant="caption" muted>{info.battery.level}%</AppText></>)}
            {info?.storage && <AppText variant="caption" muted>· {fmtBytes(info.storage.free)} free</AppText>}
          </View>
        </Card>
      </View>

      <View style={[styles.section, styles.tiles]}>
        {TILES.map((t) => (
          <View key={t.kind} style={styles.tileWrap}>
            <Card onPress={() => router.push(t.href)} accessibilityLabel={`${t.label}, ${stats[t.kind]?.count ?? 0} items`} style={styles.tile}>
              <View style={[styles.tileIcon, { backgroundColor: colors.accentSoft }]}><t.icon size={20} color={colors.text} /></View>
              <AppText variant="bodyStrong">{t.label}</AppText>
              <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>{stats[t.kind]?.count ?? 0} · {fmtBytes(stats[t.kind]?.bytes ?? 0)}</AppText>
            </Card>
          </View>
        ))}
      </View>

      {continueWatching.length > 0 && <Rail title="Continue watching" data={continueWatching} wide />}
      {recent.length > 0 && <Rail title="Recently added" data={recent} />}

      <View style={styles.section}>
        <Card onPress={() => router.push({ pathname: '/folders', params: { path: '' } })} accessibilityLabel="Browse folders" style={styles.link}>
          <Folder size={20} color={colors.text} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>Browse folders</AppText>
          <ChevronRight size={20} color={colors.textMuted} />
        </Card>
      </View>

      {!all.isLoading && all.items.length === 0 && (
        <EmptyState icon={Clock} title={all.isError ? 'Host not reachable' : 'Nothing here yet'}
          text={all.isError ? 'Make sure the host is still hosting and you’re on the same Wi-Fi.' : 'The host phone has no shareable files.'} />
      )}
    </ScrollView>
  );
}

function Rail({ title, data, wide }: { title: string; data: MediaFile[]; wide?: boolean }) {
  const w = wide ? 232 : 128;
  return (
    <View style={{ marginTop: space.xl }}>
      <AppText variant="heading" style={{ paddingHorizontal: space.lg, marginBottom: space.md }}>{title}</AppText>
      <FlatList horizontal data={data} keyExtractor={(f) => f.id} showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md }}
        renderItem={({ item }) => (
          <View style={{ width: w }}>
            <Pressy onPress={() => openFile(item, data)} accessibilityLabel={cleanName(item.name)}>
              <Thumb file={item} style={{ width: w, aspectRatio: wide ? 16 / 9 : 1, borderRadius: radius.sm }} />
              {wide && !!item.duration && <View style={{ marginTop: space.sm }}><ProgressBar value={(item.position ?? 0) / item.duration} height={3} /></View>}
              <AppText variant="captionStrong" numberOfLines={2} style={{ marginTop: space.sm }}>{cleanName(item.name)}</AppText>
              {wide && !!item.duration && <AppText variant="caption" muted>{fmtDuration(item.duration - (item.position ?? 0))} left</AppText>}
            </Pressy>
          </View>
        )} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: space.lg, marginTop: space.lg },
  headRight: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  badge: { paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill, borderWidth: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tileWrap: { flexGrow: 1, flexBasis: '45%' },
  tile: { gap: space.xs },
  tileIcon: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
