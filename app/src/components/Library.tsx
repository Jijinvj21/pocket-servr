import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { ArrowLeft, FileText, Film, Image as ImageIcon, Music } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, RefreshControl, View } from 'react-native';
import { fmtBytes } from '@/lib/format';
import { useHistory } from '@/lib/history';
import { useBottomInset, useColumns } from '@/lib/layout';
import { useFiles, type Sort } from '@/lib/library';
import { openFile } from '@/lib/open';
import { useSession } from '@/lib/session';
import type { Kind, MediaFile } from '@/lib/types';
import { useAudio } from '@/player/audio';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { FileRow, PhotoTile, VideoTile } from './media';
import { EmptyState, IconButton, ScreenHeader, Segmented } from './ui';

const META: Record<string, { title: string; icon: typeof Film; empty: string }> = {
  image: { title: 'Photos', icon: ImageIcon, empty: 'No photos' },
  video: { title: 'Videos', icon: Film, empty: 'No videos' },
  audio: { title: 'Audio', icon: Music, empty: 'No audio' },
  document: { title: 'Files', icon: FileText, empty: 'No documents' },
};

export function Library({ kind, tabs = true }: { kind: Kind; tabs?: boolean }) {
  const { colors } = useTheme();
  const [sort, setSort] = useState<Sort>('recent');
  const q = useFiles(kind, sort);
  const bottom = useBottomInset(tabs);
  const host = useSession((s) => s.host);
  const m = META[kind];
  const cols = useColumns(kind === 'image' ? 120 : 200);
  const grid = kind === 'image' || kind === 'video' ? cols : { cols: 1, size: 0, width: 0 };
  const entries = useHistory((s) => s.entries);
  const progress = useCallback((f: MediaFile) => {
    const e = host && entries[`${host.base}|${f.id}`];
    return e && e.duration ? e.position / e.duration : 0;
  }, [entries, host]);
  const activeId = useAudio((s) => s.queue[s.index]?.id);
  const open = useCallback((f: MediaFile) => openFile(f, q.items), [q.items]);
  const total = useMemo(() => q.items.reduce((a, f) => a + f.size, 0), [q.items]);

  return (
    <FlashList
      data={q.items}
      numColumns={grid.cols}
      keyExtractor={(f) => f.id}
      contentContainerStyle={{ paddingBottom: bottom, paddingHorizontal: kind === 'video' ? space.sm : 0 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.text} />}
      ListHeaderComponent={
        <View>
          <ScreenHeader title={m.title} subtitle={q.data ? `${q.items.length} items · ${fmtBytes(total)}` : undefined}
            left={tabs ? undefined : <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />} />
          <View style={{ paddingHorizontal: space.lg, paddingBottom: space.md }}>
            <Segmented value={sort} onChange={setSort} options={[{ value: 'recent', label: 'Recent' }, { value: 'name', label: 'A–Z' }, { value: 'size', label: 'Size' }]} />
          </View>
        </View>
      }
      ListEmptyComponent={q.isLoading ? <ActivityIndicator color={colors.text} style={{ marginTop: space.xxxl }} />
        : <EmptyState icon={m.icon} title={q.isError ? 'Host not reachable' : m.empty} text={q.isError ? 'Make sure the host is still hosting and you are on the same Wi-Fi.' : undefined} />}
      renderItem={({ item, index }) =>
        kind === 'image' ? <PhotoTile file={item} size={grid.size} index={index} onPress={open} />
        : kind === 'video' ? <VideoTile file={item} width={grid.size} index={index} onPress={open} progress={progress(item)} />
        : <FileRow file={item} index={index} onPress={open} active={item.id === activeId} />}
    />
  );
}
