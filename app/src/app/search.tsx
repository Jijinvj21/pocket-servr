import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { ArrowLeft, History, Search as SearchIcon, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FileRow } from '@/components/media';
import { AppText, Chip, EmptyState, IconButton, Pressy } from '@/components/ui';
import { useBottomInset } from '@/lib/layout';
import { openFile } from '@/lib/open';
import { flatFiles, useFiles } from '@/lib/queries';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, touch, type } from '@/theme/tokens';

const KINDS = [{ k: 'all', label: 'All' }, { k: 'image', label: 'Photos' }, { k: 'video', label: 'Videos' }, { k: 'audio', label: 'Audio' }, { k: 'document', label: 'Files' }];
const RECENT_KEY = 'pms.recentSearches';

export default function Search() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset(false);
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => { SecureStore.getItemAsync(RECENT_KEY).then((v) => v && setRecent(JSON.parse(v))).catch(() => {}); }, []);
  useEffect(() => { const t = setTimeout(() => setQ(text.trim()), 250); return () => clearTimeout(t); }, [text]);
  const res = useFiles(kind, q ? 'name' : 'recent', q);
  const items = useMemo(() => flatFiles(res.data), [res.data]);
  const remember = (s: string) => {
    if (!s) return;
    const next = [s, ...recent.filter((r) => r !== s)].slice(0, 8);
    setRecent(next);
    SecureStore.setItemAsync(RECENT_KEY, JSON.stringify(next)).catch(() => {});
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />
        <View style={[styles.field, { backgroundColor: colors.surfaceMuted }]}>
          <SearchIcon size={18} color={colors.textMuted} />
          <TextInput value={text} onChangeText={setText} autoFocus placeholder="Search the shared phone" placeholderTextColor={colors.textMuted}
            returnKeyType="search" onSubmitEditing={() => remember(text.trim())} accessibilityLabel="Search"
            style={[type.body, { flex: 1, color: colors.text, minHeight: touch }]} />
          {!!text && <IconButton icon={X} label="Clear search" size={18} color={colors.textMuted} onPress={() => setText('')} />}
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={{ flexGrow: 0 }}>
        {KINDS.map((c) => <Chip key={c.k} label={c.label} active={kind === c.k} onPress={() => setKind(c.k)} />)}
      </ScrollView>
      {!q && recent.length > 0 && (
        <View style={styles.recent}>
          <AppText variant="captionStrong" muted>Recent searches</AppText>
          <View style={styles.recentRow}>
            {recent.map((r) => (
              <Pressy key={r} onPress={() => setText(r)} accessibilityLabel={`Search ${r}`} style={[styles.recentItem, { backgroundColor: colors.surfaceMuted }]}>
                <History size={14} color={colors.textMuted} /><AppText variant="caption">{r}</AppText>
              </Pressy>
            ))}
          </View>
        </View>
      )}
      <FlashList
        data={items}
        keyExtractor={(f) => String(f.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: bottom }}
        onEndReached={() => res.hasNextPage && !res.isFetchingNextPage && res.fetchNextPage()}
        ListHeaderComponent={!q ? <AppText variant="captionStrong" muted style={{ paddingHorizontal: space.lg, paddingVertical: space.sm }}>Recently added</AppText> : null}
        ListEmptyComponent={res.isLoading ? <ActivityIndicator color={colors.accent} style={{ marginTop: space.xxl }} />
          : <EmptyState icon={SearchIcon} title={q ? 'No matches' : 'Nothing shared yet'} text={q ? `Nothing named like “${q}”.` : undefined} />}
        renderItem={({ item, index }) => <FileRow file={item} index={index} onPress={(f) => { remember(q); openFile(f, items); }} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.sm, paddingBottom: space.sm },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.md, borderRadius: radius.sm },
  chips: { gap: space.sm, paddingHorizontal: space.lg, paddingVertical: space.sm },
  recent: { paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.sm },
  recentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  recentItem: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.md, minHeight: 36, borderRadius: radius.pill },
});
