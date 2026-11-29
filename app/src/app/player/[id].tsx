import { router, useLocalSearchParams } from 'expo-router';
import * as ScreenOrientation from 'expo-screen-orientation';
import { ArrowLeft, Captions, Download, Info, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VLCPlayer } from '@/player/vlc';
import { Glass } from '@/components/Glass';
import { AppText, Button, IconButton } from '@/components/ui';
import { fileUrl } from '@/lib/api';
import { downloadFile } from '@/lib/download';
import { cleanName, fmtBytes, fmtDuration } from '@/lib/format';
import { positionOf, remember } from '@/lib/history';
import { findFile, useLibrary } from '@/lib/library';
import { useSession } from '@/lib/session';
import { space } from '@/theme/tokens';

type Track = { id: number; name: string };
const W = '#FAFAFA';
const M = '#A3A3A3';

/** VLC-based player: plays MKV/HEVC/AC3/subtitles straight from the host phone, seeking instantly. */
export default function Player() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const host = useSession((s) => s.host);
  const file = findFile(useLibrary().data, id);
  const [paused, setPaused] = useState(false);
  const [seek, setSeek] = useState<number | undefined>(undefined);
  const [time, setTime] = useState(0);        // seconds
  const [duration, setDuration] = useState(0); // seconds
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [controls, setControls] = useState(true);
  const [tracks, setTracks] = useState<{ audio: Track[]; text: Track[] }>({ audio: [], text: [] });
  const [audioTrack, setAudioTrack] = useState<number | undefined>(undefined);
  const [textTrack, setTextTrack] = useState<number>(-1);
  const [drag, setDrag] = useState<number | null>(null);
  const [barW, setBarW] = useState(1);
  const resumed = useRef(false);
  const lastSaved = useRef(0);
  const uri = file && host ? fileUrl(file.id) : null;

  const seekTo = (fraction: number) => {
    const f = Math.max(0, Math.min(0.999, fraction));
    setSeek(f + Math.random() * 1e-6); // a new value each time so the same spot can be sought twice
    setTime(f * duration);
  };
  const jump = (sec: number) => duration && seekTo((time + sec) / duration);

  useEffect(() => () => {
    ScreenOrientation.unlockAsync().catch(() => {});
    if (host && file && lastSaved.current) remember(host.base, file.id, lastSaved.current, duration);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const fullscreen = async () => {
    if (landscape) await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    else await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
  };

  const pickTracks = () => {
    const opts = [
      ...tracks.text.map((t) => ({ text: `Subtitles: ${t.name}`, onPress: () => setTextTrack(t.id) })),
      { text: 'Subtitles: off', onPress: () => setTextTrack(-1) },
      ...tracks.audio.filter((t) => t.id >= 0).map((t) => ({ text: `Audio: ${t.name}`, onPress: () => setAudioTrack(t.id) })),
    ];
    Alert.alert('Audio and subtitles', undefined, [...opts, { text: 'Cancel', style: 'cancel' as const }]);
  };

  const onBar = (e: GestureResponderEvent) => Math.max(0, Math.min(1, e.nativeEvent.locationX / barW));
  const shown = drag ?? (duration ? time / duration : 0);
  const videoH = landscape ? height : Math.min((width * 9) / 16, height * 0.6);

  return (
    <View style={styles.screen}>
      {!landscape && (
        <View style={[styles.top, { paddingTop: insets.top }]}>
          <IconButton icon={ArrowLeft} label="Back" color={W} onPress={() => router.back()} />
          <AppText variant="bodyStrong" color={W} numberOfLines={1} style={{ flex: 1 }}>{file ? cleanName(file.name) : ''}</AppText>
        </View>
      )}
      <Pressable onPress={() => setControls((c) => !c)} style={{ width, height: videoH, backgroundColor: '#000' }} accessibilityLabel={controls ? 'Hide controls' : 'Show controls'}>
        {uri && (
          <VLCPlayer
            style={StyleSheet.absoluteFill}
            source={{ uri, initType: 2, initOptions: ['--network-caching=1500'] }}
            paused={paused}
            seek={seek}
            audioTrack={audioTrack}
            textTrack={textTrack}
            resizeMode="contain"
            autoAspectRatio
            onLoad={(info) => {
              setDuration((info.duration || 0) / 1000);
              setTracks({ audio: (info.audioTracks ?? []) as Track[], text: (info.textTracks ?? []) as Track[] });
              const prev = host && file ? positionOf(host.base, file.id) : undefined;
              if (!resumed.current && prev && prev.position > 5 && info.duration && prev.position < info.duration / 1000 - 15) {
                resumed.current = true;
                setSeek(prev.position / (info.duration / 1000));
              }
            }}
            onPlaying={() => { setBuffering(false); setError(null); }}
            onBuffering={() => setBuffering(true)}
            onProgress={(e) => {
              const t = (e.currentTime || 0) / 1000;
              setTime(t);
              setBuffering(false);
              if (e.duration) setDuration(e.duration / 1000);
              if (host && file && Math.abs(t - lastSaved.current) >= 10) { lastSaved.current = t; remember(host.base, file.id, t, (e.duration || 0) / 1000); }
            }}
            onEnd={() => { setPaused(true); if (host && file) remember(host.base, file.id, 0, duration); }}
            onError={() => setError('This video can’t be played. Is the host still sharing on the same Wi-Fi?')}
          />
        )}
        {buffering && !error && <View style={styles.center} pointerEvents="none"><ActivityIndicator color={W} size="large" /></View>}
        {error && <View style={styles.center}><AppText color={W} center>{error}</AppText></View>}
        {controls && !error && (
          <Glass radius={0} style={styles.controls}>
            <View style={styles.buttons}>
              <IconButton icon={RotateCcw} label="Back 10 seconds" color={W} onPress={() => jump(-10)} />
              <IconButton icon={paused ? Play : Pause} label={paused ? 'Play' : 'Pause'} color={W} size={28} onPress={() => setPaused((p) => !p)} />
              <IconButton icon={RotateCw} label="Forward 10 seconds" color={W} onPress={() => jump(10)} />
              <View style={{ flex: 1 }} />
              {(tracks.text.length > 0 || tracks.audio.length > 1) && <IconButton icon={Captions} label="Audio and subtitles" color={W} onPress={pickTracks} />}
              <IconButton icon={landscape ? Minimize : Maximize} label={landscape ? 'Exit full screen' : 'Full screen'} color={W} onPress={fullscreen} />
            </View>
            <View style={styles.seekRow}>
              <AppText variant="caption" color={W} style={styles.time}>{fmtDuration(shown * duration) || '0:00'}</AppText>
              <View style={styles.track} onLayout={(e) => setBarW(e.nativeEvent.layout.width || 1)}
                onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
                onResponderGrant={(e) => setDrag(onBar(e))} onResponderMove={(e) => setDrag(onBar(e))}
                onResponderRelease={(e) => { const f = onBar(e); setDrag(null); seekTo(f); }}
                accessible accessibilityRole="adjustable" accessibilityLabel="Seek"
                accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(time) }}
                accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
                onAccessibilityAction={(e) => jump(e.nativeEvent.actionName === 'increment' ? 30 : -30)}>
                <View style={styles.rail}><View style={[styles.fill, { width: `${shown * 100}%` }]} /></View>
                <View style={[styles.knob, { left: `${shown * 100}%` }]} />
              </View>
              <AppText variant="caption" color={W} style={styles.time}>{fmtDuration(duration) || '--:--'}</AppText>
            </View>
          </Glass>
        )}
      </Pressable>
      {!landscape && file && (
        <View style={[styles.info, { paddingBottom: insets.bottom + space.xl }]}>
          <AppText variant="caption" color={M}>{fmtBytes(file.size)} · {file.ext.toUpperCase()}{duration ? ` · ${fmtDuration(duration)}` : ''} · streaming from {useSession.getState().info?.name || 'the host'}</AppText>
          <View style={styles.actions}>
            <Button title="Download" icon={Download} variant="secondary" onPress={() => downloadFile(file)} style={{ flex: 1 }} />
            <Button title="Details" icon={Info} variant="secondary" onPress={() => router.push({ pathname: '/info/[id]', params: { id: file.id } })} style={{ flex: 1 }} />
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingBottom: space.xs },
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', padding: space.xl },
  controls: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: space.sm, paddingBottom: space.sm },
  buttons: { flexDirection: 'row', alignItems: 'center' },
  seekRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm },
  time: { minWidth: 48, textAlign: 'center', fontVariant: ['tabular-nums'] },
  track: { flex: 1, height: 32, justifyContent: 'center' },
  rail: { height: 4, borderRadius: 2, backgroundColor: 'rgba(250,250,250,0.3)', overflow: 'hidden' },
  fill: { height: 4, backgroundColor: W },
  knob: { position: 'absolute', width: 14, height: 14, borderRadius: 7, marginLeft: -7, backgroundColor: W },
  info: { padding: space.lg, gap: space.md },
  actions: { flexDirection: 'row', gap: space.sm },
});
