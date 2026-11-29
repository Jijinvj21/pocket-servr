import { FlashList } from '@shopify/flash-list';
import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ChevronRight, Folder, FolderOpen } from 'lucide-react-native';
import { useMemo } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { FileRow } from '@/components/media';
import { AppText, EmptyState, IconButton, Pressy, ScreenHeader } from '@/components/ui';
import { useBottomInset } from '@/lib/layout';
import { openFile } from '@/lib/open';
import { useFolder } from '@/lib/queries';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

type Row = { type: 'dir'; path: string; name: string } | { type: 'file'; file: import('@/lib/types').MediaFile };

export default function Folders() {
  const { colors } = useTheme();
  const { root = '0', path = '' } = useLocalSearchParams<{ root?: string; path?: string }>();
  const q = useFolder(Number(root), path);
  const bottom = useBottomInset(false);
  const crumbs = path ? path.split('/') : [];
  const rows = useMemo<Row[]>(() => [
    ...(q.data?.dirs ?? []).map((d) => ({ type: 'dir' as const, ...d })),
    ...(q.data?.files ?? []).map((file) => ({ type: 'file' as const, file })),
  ], [q.data]);
  const files = useMemo(() => q.data?.files ?? [], [q.data]);
  const go = (p: string) => router.push({ pathname: '/folders', params: { root, path: p } });

  return (
    <FlashList
      data={rows}
      keyExtractor={(r) => (r.type === 'dir' ? `d:${r.path}` : `f:${r.file.id}`)}
      contentContainerStyle={{ paddingBottom: bottom }}
      ListHeaderComponent={
        <View>
          <ScreenHeader title={crumbs.at(-1) || q.data?.rootName || 'Folders'} left={<IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.crumbs} accessibilityLabel="Folder path">
            <Pressy onPress={() => go('')} style={styles.crumb} accessibilityLabel={q.data?.rootName || 'Top'}><AppText variant="captionStrong">{q.data?.rootName || 'Top'}</AppText></Pressy>
            {crumbs.map((c, i) => (
              <View key={i} style={styles.crumbRow}>
                <ChevronRight size={14} color={colors.textMuted} />
                <Pressy onPress={() => go(crumbs.slice(0, i + 1).join('/'))} style={styles.crumb} accessibilityLabel={c}><AppText variant="captionStrong" numberOfLines={1}>{c}</AppText></Pressy>
              </View>
            ))}
          </ScrollView>
        </View>
      }
      ListEmptyComponent={q.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: space.xxxl }} />
        : <EmptyState icon={FolderOpen} title={q.isError ? 'Not available' : 'Empty folder'} text={q.isError ? 'The host is not sharing right now, or the folder was moved.' : undefined} />}
      renderItem={({ item, index }) => item.type === 'dir' ? (
        <Pressy onPress={() => go(item.path)} accessibilityLabel={`Folder ${item.name}`} style={styles.dir}>
          <View style={[styles.dirIcon, { backgroundColor: colors.accentSoft }]}><Folder size={20} color={colors.accent} /></View>
          <AppText variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>{item.name}</AppText>
          <ChevronRight size={20} color={colors.textMuted} />
        </Pressy>
      ) : <FileRow file={item.file} index={index} onPress={(f) => openFile(f, files)} />}
    />
  );
}

const styles = StyleSheet.create({
  crumbs: { paddingHorizontal: space.lg, paddingBottom: space.md, alignItems: 'center' },
  crumbRow: { flexDirection: 'row', alignItems: 'center' },
  crumb: { paddingHorizontal: space.sm, minHeight: 36, justifyContent: 'center', borderRadius: space.sm, maxWidth: 200 },
  dir: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, minHeight: 64 },
  dirIcon: { width: 48, height: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
