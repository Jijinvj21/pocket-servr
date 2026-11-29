import { useLocalSearchParams } from 'expo-router';
import { Download, Share2 } from 'lucide-react-native';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button } from '@/components/ui';
import { downloadFile, shareFile } from '@/lib/download';
import { fmtBytes, fmtDate } from '@/lib/format';
import { findFile, useLibrary } from '@/lib/library';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';

/** Native sheet: file details + Download / Share. */
export default function InfoSheet() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const f = findFile(useLibrary().data, id);
  const rows: [string, string][] = f ? [
    ['Name', f.name], ['Type', `${f.kind} · ${f.ext.toUpperCase()}`], ['Size', fmtBytes(f.size)],
    ['Modified', fmtDate(f.mtime)], ['Folder', f.dir || '/'],
  ] : [];
  return (
    <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.lg }} style={{ backgroundColor: colors.surface }}>
      <AppText variant="heading">File information</AppText>
      <View>
        {rows.map(([k, v], i) => (
          <View key={k} style={[styles.row, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }]}>
            <AppText variant="caption" muted style={{ width: 96 }}>{k}</AppText>
            <AppText variant="caption" selectable style={{ flex: 1, textAlign: 'right' }}>{v}</AppText>
          </View>
        ))}
      </View>
      {f && <Button title="Download to this phone" icon={Download} onPress={() => downloadFile(f)} />}
      {f && <Button title="Open with…" icon={Share2} variant="secondary" onPress={() => shareFile(f)} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: space.md, paddingVertical: space.md } });
