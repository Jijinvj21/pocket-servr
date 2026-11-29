import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TAB_BAR_HEIGHT } from '@/components/TabBar';
import { useAudio } from '@/player/audio';
import { space } from '@/theme/tokens';

/** Bottom padding so content is never hidden behind the tab bar or the mini player. */
export function useBottomInset(tabs = true) {
  const insets = useSafeAreaInsets();
  const playing = useAudio((s) => s.index >= 0);
  return (tabs ? TAB_BAR_HEIGHT : 0) + insets.bottom + (playing ? 72 : 0) + space.lg;
}

/** Responsive grid: columns by width (phone / large phone / tablet, portrait or landscape). */
export function useColumns(min: number) {
  const { width } = useWindowDimensions();
  const cols = Math.max(2, Math.floor(width / min));
  return { cols, size: width / cols, width };
}
