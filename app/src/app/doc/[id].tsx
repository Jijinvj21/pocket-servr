import { router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Download, FileText, Share2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, Card, EmptyState, IconButton, ScreenHeader } from '@/components/ui';
import { fileUrl } from '@/lib/api';
import { downloadFile, shareFile } from '@/lib/download';
import { fmtBytes, fmtDate } from '@/lib/format';
import { findFile, useLibrary } from '@/lib/library';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';

const TEXT = new Set(['txt', 'md', 'csv', 'json', 'xml', 'log', 'srt', 'vtt', 'ass', 'html', 'htm']);
const LIMIT = 1024 * 1024;

/** Text files are previewed here; everything else can be downloaded or opened in another app. */
export default function Doc() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const lib = useLibrary();
  const f = findFile(lib.data, id);
  const [text, setText] = useState<string | null>(null);
  const isText = !!f && TEXT.has(f.ext);

  useEffect(() => {
    if (!f || !TEXT.has(f.ext)) return;
    fetch(fileUrl(f.id), { headers: f.size > LIMIT ? { Range: `bytes=0-${LIMIT - 1}` } : {} })
      .then((r) => r.text()).then(setText).catch(() => setText('Couldn’t load this file.'));
  }, [f]);

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader title={f?.name ?? ''} subtitle={f ? `${fmtBytes(f.size)} · ${fmtDate(f.mtime)}` : undefined}
        left={<IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />}
        right={f ? <IconButton icon={Download} label="Download" onPress={() => downloadFile(f)} /> : undefined} />
      {lib.isLoading && <ActivityIndicator color={colors.text} style={{ marginTop: space.xxxl }} />}
      {!lib.isLoading && !f && <EmptyState icon={FileText} title="Not available" text="This file is no longer on the host phone." />}
      {f && isText && (
        <ScrollView contentContainerStyle={{ padding: space.lg, paddingBottom: insets.bottom + space.xl }}>
          {f.size > LIMIT && <AppText variant="caption" muted style={{ marginBottom: space.sm }}>Showing the first 1 MB.</AppText>}
          {text === null ? <ActivityIndicator color={colors.text} /> : (
            <Card><AppText selectable style={{ fontFamily: 'monospace', fontSize: 13, lineHeight: 20 }}>{text}</AppText></Card>
          )}
        </ScrollView>
      )}
      {f && !isText && (
        <View style={styles.center}>
          <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}><FileText size={40} color={colors.text} /></View>
          <AppText variant="heading" center numberOfLines={3}>{f.name}</AppText>
          <AppText muted center>{f.ext.toUpperCase()} · {fmtBytes(f.size)}</AppText>
          <Button title="Download" icon={Download} onPress={() => downloadFile(f)} style={{ alignSelf: 'stretch' }} />
          <Button title="Open with…" icon={Share2} variant="secondary" onPress={() => shareFile(f)} style={{ alignSelf: 'stretch' }} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xl, maxWidth: 480, alignSelf: 'center', width: '100%' },
  icon: { width: 88, height: 88, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
});
