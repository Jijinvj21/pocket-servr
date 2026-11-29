import { useLocalSearchParams } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button } from '@/components/ui';
import { shareFile } from '@/lib/download';
import { fmtBytes, fmtDate, fmtDuration } from '@/lib/format';
import { useFile } from '@/lib/queries';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

/** Native sheet with everything known about a file. */
export default function InfoSheet() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useFile(Number(id));
  const [busy, setBusy] = useState(false);
  const f = q.data?.file;
  const p = q.data?.info;
  const v = p?.video;
  const rows: [string, string | null | undefined][] = f ? [
    ['Name', f.name],
    ['Type', `${f.kind} · ${f.ext.toUpperCase()}`],
    ['Size', fmtBytes(f.size)],
    ['Modified', fmtDate(f.mtime)],
    ['Folder', f.dir || '/'],
    ['Duration', p?.duration ? fmtDuration(p.duration) : null],
    ['Video', v ? `${v.codec}${v.profile ? ` (${v.profile})` : ''} · ${v.width}×${v.height}${v.fps ? ` · ${Math.round(v.fps * 100) / 100} fps` : ''}` : null],
    ...(p?.audio ?? []).map((a): [string, string] => ['Audio', `${a.codec} · ${a.channels} ch${a.lang ? ` · ${a.lang}` : ''}`]),
    ['Subtitles', p?.subtitles.length ? p.subtitles.map((s) => s.lang || s.codec).join(', ') : null],
    ['Bitrate', p?.bitrate ? `${(p.bitrate / 1e6).toFixed(1)} Mbit/s` : null],
  ] : [];

  return (
    <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.lg }} style={{ backgroundColor: colors.surface }}>
      <AppText variant="heading">File information</AppText>
      {!f && <ActivityIndicator color={colors.accent} />}
      <View>
        {rows.filter(([, val]) => !!val).map(([k, val], i) => (
          <View key={`${k}${i}`} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
            <AppText variant="caption" muted style={{ width: 96 }}>{k}</AppText>
            <AppText variant="caption" selectable style={{ flex: 1, textAlign: 'right' }}>{val}</AppText>
          </View>
        ))}
      </View>
      {f && <Button title="Save or share" icon={Share2} loading={busy} onPress={async () => { setBusy(true); try { await shareFile(f); } finally { setBusy(false); } }} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md, paddingVertical: space.md } });
