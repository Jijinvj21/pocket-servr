import { router } from 'expo-router';
import { ChevronRight, Clock, FileText, Film, Folder, Image as ImageIcon, Music, Search } from 'lucide-react-native';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { enter, Thumb } from '@/components/media';
import { AppText, Card, EmptyState, IconButton, ProgressBar, Pressy, ScreenHeader, StatusDot } from '@/components/ui';
import { HostShareCard } from '@/host/HostShareCard';
import { cleanName, fmtBytes, fmtDuration, greeting } from '@/lib/format';
import { useBottomInset } from '@/lib/layout';
import { openFile } from '@/lib/open';
import { flatFiles, useFiles, useRecent } from '@/lib/queries';
import { useSession } from '@/lib/session';
import type { Kind, MediaFile } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

const TILES: { kind: Kind; label: string; icon: typeof Film; href: '/photos' | '/videos' | '/audio' | '/files'; tint: string }[] = [
  { kind: 'image', label: 'Photos', icon: ImageIcon, href: '/photos', tint: '#8B5CF6' },
  { kind: 'video', label: 'Videos', icon: Film, href: '/videos', tint: '#E11D48' },
  { kind: 'audio', label: 'Audio', icon: Music, href: '/audio', tint: '#0EA5E9' },
  { kind: 'document', label: 'Files', icon: FileText, href: '/files', tint: '#F59E0B' },
];

export default function Home() {
  const { colors } = useTheme();
  const bottom = useBottomInset();
  const me = useSession((s) => s.me);
  const status = useSession((s) => s.status);
  const conn = useSession((s) => s.conn);
  const owner = me?.role === 'owner';
  const host = status?.host;
  const played = useRecent('played');
  const added = useFiles('all', 'recent');
  const recent = flatFiles(added.data).slice(0, 16);
  const continueWatching = (played.data?.items ?? []).filter((f) => f.duration && (f.position ?? 0) < f.duration - 30);
  const kinds = status?.library.byKind ?? {};
  const nothing = !added.isLoading && recent.length === 0;

  return (
    <ScrollView contentContainerStyle={{ paddingBottom: bottom }}
      refreshControl={<RefreshControl refreshing={added.isRefetching} onRefresh={() => { added.refetch(); played.refetch(); }} tintColor={colors.accent} />}>
      <ScreenHeader title={greeting()} subtitle={<StatusDot state={conn} />}
        right={<IconButton icon={Search} label="Search" onPress={() => router.push('/search')} filled />} />

      <View style={styles.section}>
        {owner ? <HostShareCard /> : host && (
          <Card style={styles.banner}>
            <AppText variant="bodyStrong">{host.agent.sharing ? `Shared by ${host.name}` : `${host.name} is not sharing right now`}</AppText>
            <AppText variant="caption" muted>{host.agent.sharing ? 'Browse their photos, videos and files below.' : 'When the host taps Share this phone, their files appear here.'}</AppText>
          </Card>
        )}
      </View>

      <View style={[styles.section, styles.tiles]}>
        {TILES.map((t, i) => (
          <Animated.View key={t.kind} entering={enter(i)} style={styles.tileWrap}>
            <Card onPress={() => router.push(t.href)} accessibilityLabel={`${t.label}, ${kinds[t.kind]?.count ?? 0} items`} style={styles.tile}>
              <View style={[styles.tileIcon, { backgroundColor: `${t.tint}1F` }]}><t.icon size={20} color={t.tint} /></View>
              <AppText variant="bodyStrong">{t.label}</AppText>
              <AppText variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>{kinds[t.kind]?.count ?? 0} · {fmtBytes(kinds[t.kind]?.bytes ?? 0)}</AppText>
            </Card>
          </Animated.View>
        ))}
      </View>

      {continueWatching.length > 0 && (
        <Rail title="Continue watching" data={continueWatching} wide />
      )}
      {recent.length > 0 && <Rail title="Recently added" data={recent} />}

      <View style={styles.section}>
        <Card onPress={() => router.push({ pathname: '/folders', params: { root: '0', path: '' } })} accessibilityLabel="Browse folders" style={styles.link}>
          <Folder size={20} color={colors.accent} />
          <AppText variant="bodyStrong" style={{ flex: 1 }}>Browse folders</AppText>
          <ChevronRight size={20} color={colors.textMuted} />
        </Card>
      </View>

      {nothing && (
        <EmptyState icon={Clock} title="Nothing shared yet"
          text={owner ? 'Tap “Share this phone” above to let everyone open this phone’s files.' : `Waiting for ${host?.name || 'the host'} to share their phone.`} />
      )}
    </ScrollView>
  );
}

function Rail({ title, data, wide }: { title: string; data: MediaFile[]; wide?: boolean }) {
  const w = wide ? 232 : 128;
  return (
    <View style={{ marginTop: space.xl }}>
      <AppText variant="heading" style={{ paddingHorizontal: space.lg, marginBottom: space.md }}>{title}</AppText>
      <FlatList horizontal data={data} keyExtractor={(f) => String(f.id)} showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space.lg, gap: space.md }}
        renderItem={({ item, index }) => (
          <Animated.View entering={enter(index)} style={{ width: w }}>
            <Pressy onPress={() => openFile(item, data)} accessibilityLabel={cleanName(item.name)}>
              <Thumb file={item} style={{ width: w, aspectRatio: wide ? 16 / 9 : 1, borderRadius: radius.sm }} />
              {wide && !!item.duration && <View style={{ marginTop: space.sm }}><ProgressBar value={(item.position ?? 0) / item.duration} height={3} /></View>}
              <AppText variant="captionStrong" numberOfLines={2} style={{ marginTop: space.sm }}>{cleanName(item.name)}</AppText>
              {wide && !!item.duration && <AppText variant="caption" muted>{fmtDuration(item.duration - (item.position ?? 0))} left</AppText>}
            </Pressy>
          </Animated.View>
        )} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: space.lg, marginTop: space.lg },
  banner: { gap: space.xs },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  tileWrap: { flexGrow: 1, flexBasis: '45%' },
  tile: { gap: space.xs },
  tileIcon: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  link: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
