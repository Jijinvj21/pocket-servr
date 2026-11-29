import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Download, Info, Share2, X } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useTapGesture } from 'react-native-gesture-handler';
import Animated, { ReduceMotion, runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass } from '@/components/Glass';
import { AppText, IconButton } from '@/components/ui';
import { thumbUrl } from '@/lib/api';
import { downloadFile, shareFile } from '@/lib/download';
import { fmtBytes } from '@/lib/format';
import { useViewer } from '@/lib/open';
import type { MediaFile } from '@/lib/types';
import { space } from '@/theme/tokens';

const spring = { damping: 20, stiffness: 220, reduceMotion: ReduceMotion.System }; // zoom follows the gesture

/** Full-screen photos: swipe between them, pinch or double-tap to zoom, pan when zoomed. */
export default function Viewer() {
  const { items, index } = useViewer();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [i, setI] = useState(index);
  const [zoomed, setZoomed] = useState(false);
  const f = items[i];

  return (
    <View style={styles.screen}>
      <FlatList
        data={items}
        horizontal
        pagingEnabled
        scrollEnabled={!zoomed}
        initialScrollIndex={index}
        getItemLayout={(_, n) => ({ length: width, offset: width * n, index: n })}
        keyExtractor={(x) => x.id}
        showsHorizontalScrollIndicator={false}
        windowSize={3}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => <Zoomable file={item} width={width} height={height} onZoom={setZoomed} />}
      />
      <Glass radius={0} style={[styles.bar, { paddingTop: insets.top + space.xs }]}>
        <IconButton icon={X} label="Close" color="#fff" onPress={() => router.back()} />
        <View style={{ flex: 1 }}>
          <AppText variant="captionStrong" color="#fff" numberOfLines={1}>{f?.name}</AppText>
          <AppText variant="caption" color="#CBD5E1">{i + 1} / {items.length}{f ? ` · ${fmtBytes(f.size)}` : ''}</AppText>
        </View>
        {f && <IconButton icon={Info} label="Details" color="#fff" onPress={() => router.push({ pathname: '/info/[id]', params: { id: f.id } })} />}
        {f && <IconButton icon={Share2} label="Share" color="#fff" onPress={() => shareFile(f)} />}
        {f && <IconButton icon={Download} label="Download to this phone" color="#fff" onPress={() => downloadFile(f)} />}
      </Glass>
    </View>
  );
}

function Zoomable({ file, width, height, onZoom }: { file: MediaFile; width: number; height: number; onZoom: (z: boolean) => void }) {
  const [zoomed, setZoomed] = useState(false);
  const scale = useSharedValue(1);
  const saved = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  const report = useCallback((z: boolean) => { setZoomed(z); onZoom(z); }, [onZoom]);

  const pinch = usePinchGesture({
    onUpdate: (e) => { 'worklet'; scale.value = Math.min(5, Math.max(1, saved.value * e.scale)); },
    onDeactivate: () => {
      'worklet';
      if (scale.value < 1.05) { scale.value = withSpring(1, spring); tx.value = withSpring(0, spring); ty.value = withSpring(0, spring); sx.value = 0; sy.value = 0; }
      saved.value = scale.value < 1.05 ? 1 : scale.value;
      runOnJS(report)(saved.value > 1);
    },
  });
  const pan = usePanGesture({
    enabled: zoomed, // when not zoomed, horizontal swipes page between photos
    onUpdate: (e) => { 'worklet'; tx.value = sx.value + e.translationX; ty.value = sy.value + e.translationY; },
    onDeactivate: () => { 'worklet'; sx.value = tx.value; sy.value = ty.value; },
  });
  const doubleTap = useTapGesture({
    numberOfTaps: 2,
    onActivate: () => {
      'worklet';
      const next = saved.value > 1 ? 1 : 2.5;
      scale.value = withSpring(next, spring);
      saved.value = next;
      if (next === 1) { tx.value = withSpring(0, spring); ty.value = withSpring(0, spring); sx.value = 0; sy.value = 0; }
      runOnJS(report)(next > 1);
    },
  });
  const gesture = useSimultaneousGestures(pinch, pan, doubleTap);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }] }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[{ width, height }, style]} accessible accessibilityRole="image" accessibilityLabel={file.name} accessibilityHint="Double-tap to zoom">
        <Image source={{ uri: thumbUrl(file.id, 2048) }} placeholder={{ uri: thumbUrl(file.id) }} style={StyleSheet.absoluteFill} contentFit="contain" recyclingKey={file.id} />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingBottom: space.sm },
});
