import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, FileText, Info, Share2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, Card, EmptyState, IconButton, ScreenHeader } from '@/components/ui';
import { authHeaders, rawUrl } from '@/lib/api';
import { shareFile } from '@/lib/download';
import { fmtBytes, fmtDate } from '@/lib/format';
import { useFile } from '@/lib/queries';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

const TEXT = new Set(['txt', 'md', 'csv', 'json', 'xml', 'log', 'srt', 'vtt', 'ass', 'html', 'htm']);
const LIMIT = 1024 * 1024;

/** Text files are previewed here; everything else opens in another app via the share sheet. */
export default function Doc() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useFile(Number(id));
  const f = q.data?.file;
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isText = !!f && TEXT.has(f.ext);

  useEffect(() => {
    if (!f || !TEXT.has(f.ext)) return;
    fetch(rawUrl(f.id), { headers: { ...authHeaders(), ...(f.size > LIMIT ? { Range: `bytes=0-${LIMIT - 1}` } : {}) } })
      .then((r) => r.text()).then(setText).catch(() => setText('Couldn’t load this file.'));
  }, [f]);

  const open = async () => { if (!f) return; setBusy(true); try { await shareFile(f); } finally { setBusy(false); } };

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={f?.name ?? ''} subtitle={f ? `${fmtBytes(f.size)} · ${fmtDate(f.mtime)}` : undefined}
        left={<IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />}
        right={f ? <IconButton icon={Info} label="Details" onPress={() => router.push({ pathname: '/info/[id]', params: { id: String(f.id) } })} /> : undefined} />
      {q.isLoading && <ActivityIndicator color={colors.accent} style={{ marginTop: space.xxxl }} />}
      {q.isError && <EmptyState icon={FileText} title="Not available" text="The host is not sharing this file right now." />}
      {f && isText && (
        <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: insets.bottom + space.xl }}>
          {f.size > LIMIT && <AppText variant="caption" muted style={{ marginBottom: space.sm }}>Showing the first 1 MB.</AppText>}
          {text === null ? <ActivityIndicator color={colors.accent} /> : (
            <Card><AppText selectable style={{ fontFamily: 'monospace', fontSize: 13, lineHeight: 20 }}>{text}</AppText></Card>
          )}
        </ScrollView>
      )}
      {f && !isText && (
        <View style={styles.center}>
          <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}><FileText size={40} color={colors.accent} /></View>
          <AppText variant="heading" center numberOfLines={3}>{f.name}</AppText>
          <AppText muted center>{f.ext.toUpperCase()} · {fmtBytes(f.size)}. Open it with another app on this phone.</AppText>
          <Button title="Open or save" icon={Share2} loading={busy} onPress={open} style={{ alignSelf: 'stretch' }} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xl, maxWidth: 480, alignSelf: 'center', width: '100%' },
  icon: { width: 88, height: 88, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
});
