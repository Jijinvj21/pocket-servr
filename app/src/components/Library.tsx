import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { ArrowLeft, FileText, Film, Image as ImageIcon, Music } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';
import { fmtBytes } from '@/lib/format';
import { useBottomInset, useColumns } from '@/lib/layout';
import { openFile } from '@/lib/open';
import { flatFiles, useFiles, useRecent } from '@/lib/queries';
import { useSession } from '@/lib/session';
import type { Kind, MediaFile } from '@/lib/types';
import { useAudio } from '@/player/audio';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { FileRow, PhotoTile, VideoTile } from './media';
import { EmptyState, IconButton, ScreenHeader, Segmented } from './ui';

const META: Record<string, { title: string; icon: typeof Film; empty: string }> = {
  image: { title: 'Photos', icon: ImageIcon, empty: 'No photos shared yet' },
  video: { title: 'Videos', icon: Film, empty: 'No videos shared yet' },
  audio: { title: 'Audio', icon: Music, empty: 'No audio shared yet' },
  document: { title: 'Files', icon: FileText, empty: 'No files shared yet' },
};
type Sort = 'recent' | 'name' | 'size';

export function Library({ kind, tabs = true }: { kind: Kind; tabs?: boolean }) {
  const { colors } = useTheme();
  const [sort, setSort] = useState<Sort>('recent');
  const q = useFiles(kind, sort);
  const items = useMemo(() => flatFiles(q.data), [q.data]);
  const stat = useSession((s) => s.status?.library.byKind[kind]);
  const owner = useSession((s) => s.me?.role === 'owner');
  const bottom = useBottomInset(tabs);
  const m = META[kind];
  const cols = useColumns(kind === 'image' ? 120 : 200); // hooks always run in the same order
  const grid = kind === 'image' || kind === 'video' ? cols : { cols: 1, size: 0, width: 0 };
  const played = useRecent('played');
  const progress = useMemo(() => new Map((played.data?.items ?? []).map((f) => [f.id, f.duration ? (f.position ?? 0) / f.duration : 0])), [played.data]);
  const activeId = useAudio((s) => s.queue[s.index]?.id);
  const open = useCallback((f: MediaFile) => openFile(f, items), [items]);

  return (
    <FlashList
      data={items}
      numColumns={grid.cols}
      keyExtractor={(f) => String(f.id)}
      contentContainerStyle={{ paddingBottom: bottom, paddingHorizontal: kind === 'image' ? 0 : kind === 'video' ? space.sm : 0 }}
      onEndReached={() => q.hasNextPage && !q.isFetchingNextPage && q.fetchNextPage()}
      onEndReachedThreshold={0.6}
      refreshControl={<RefreshControl refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => { q.refetch(); }} tintColor={colors.accent} />}
      ListHeaderComponent={
        <View>
          <ScreenHeader title={m.title} subtitle={stat ? `${stat.count} items · ${fmtBytes(stat.bytes)}` : undefined}
            left={tabs ? undefined : <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />} />
          <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
            <Segmented value={sort} onChange={setSort} options={[{ value: 'recent', label: 'Recent' }, { value: 'name', label: 'A–Z' }, { value: 'size', label: 'Size' }]} />
          </View>
        </View>
      }
      ListEmptyComponent={q.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: space.xxxl }} />
        : <EmptyState icon={m.icon} title={m.empty} text={owner ? 'Tap “Share this phone” on Home to show this phone’s files.' : 'The host is not sharing these right now.'} />}
      ListFooterComponent={q.isFetchingNextPage ? <ActivityIndicator color={colors.accent} style={{ margin: space.xl }} /> : null}
      renderItem={({ item, index }) =>
        kind === 'image' ? <PhotoTile file={item} size={grid.size} index={index} onPress={open} />
        : kind === 'video' ? <VideoTile file={item} width={grid.size} index={index} onPress={open} progress={progress.get(item.id)} />
        : <FileRow file={item} index={index} onPress={open} active={item.id === activeId} />}
    />
  );
}
