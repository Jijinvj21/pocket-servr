import { useEvent } from 'expo';
import { router, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { ArrowLeft, Captions, Cpu, Info, RefreshCw, RotateCcw, Sparkles } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, IconButton, Pressy } from '@/components/ui';
import { absUrl, api, authHeaders } from '@/lib/api';
import { caps } from '@/lib/caps';
import { cleanName, fmtBytes, fmtDuration } from '@/lib/format';
import { useFile } from '@/lib/queries';
import type { PlayPlan } from '@/lib/types';
import { motion, radius, space } from '@/theme/tokens';

const MODE = {
  direct: { label: 'Original file', hint: 'Playing the file as-is', icon: Sparkles },
  remux: { label: 'Smart streaming', hint: 'Repackaged for this device - no quality loss', icon: Sparkles },
  transcode: { label: 'Converting', hint: 'The server converts this format for your device', icon: Cpu },
} as const;
const WHITE = '#F8FAFC';
const MUTED = '#94A3B8';

export default function Player() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const file = useFile(Number(id)).data?.file;
  const [plan, setPlan] = useState<PlayPlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [resumed, setResumed] = useState(0);
  const lastSaved = useRef(0);
  const pendingResume = useRef(0);
  const player = useVideoPlayer(null, (p) => {
    p.timeUpdateEventInterval = 5;
    p.staysActiveInBackground = true;
    p.showNowPlayingNotification = true;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  // Ask the server how to play this file on this device, then load it.
  useEffect(() => {
    let cancelled = false;
    setPlan(null); setError(null);
    api<PlayPlan>(`/files/${id}/play`, { method: 'POST', body: { caps } })
      .then(async (p) => {
        if (cancelled) return;
        setPlan(p);
        const hls = p.mode !== 'direct';
        await player.replaceAsync({
          uri: absUrl(hls ? p.masterUrl ?? p.url : p.url),
          headers: authHeaders(),
          contentType: hls ? 'hls' : 'auto',
          metadata: { title: file ? cleanName(file.name) : 'Pocket Media', artist: 'Pocket Media' },
        });
        pendingResume.current = p.resume > 5 && p.resume < p.duration - 15 ? p.resume : 0;
        player.play();
      })
      .catch((e) => !cancelled && setError(e?.status === 503 ? 'Another video is being converted on the server. Try again in a moment.' : 'This file couldn’t be prepared for playback.'));
    return () => { cancelled = true; };
  }, [id, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  // Save the position every ~10 s, and when leaving; free the server-side stream on exit.
  useEffect(() => {
    if (!plan) return;
    const save = () => {
      const t = player.currentTime;
      if (!t || Math.abs(t - lastSaved.current) < 10) return;
      lastSaved.current = t;
      api(`/files/${id}/progress`, { method: 'POST', body: { position: t, duration: plan.duration || player.duration } }).catch(() => {});
    };
    const sub = player.addListener('timeUpdate', save);
    return () => {
      sub.remove();
      lastSaved.current = -999; save();
      if (plan.session) api(`/hls/${plan.session}`, { method: 'DELETE' }).catch(() => {});
    };
  }, [plan, id, player]);

  useEffect(() => {
    if (status === 'error') setError('Playback failed. Check your connection and try again.');
    // Seek only once the stream is ready (Android ignores seeks before that).
    if (status === 'readyToPlay' && pendingResume.current) {
      player.currentTime = pendingResume.current;
      setResumed(pendingResume.current);
      pendingResume.current = 0;
    }
  }, [status, player]);

  const mode = plan ? MODE[plan.mode] : null;
  const videoH = landscape ? height : Math.min((width * 9) / 16, height * 0.6);
  return (
    <View style={styles.screen}>
      {!landscape && (
        <View style={[styles.top, { paddingTop: insets.top }]}>
          <IconButton icon={ArrowLeft} label="Back" color={WHITE} onPress={() => router.back()} />
          <AppText variant="bodyStrong" color={WHITE} numberOfLines={1} style={{ flex: 1 }}>{file ? cleanName(file.name) : ''}</AppText>
        </View>
      )}
      <View style={{ width, height: videoH, backgroundColor: '#000' }}>
        <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls contentFit="contain"
          fullscreenOptions={{ enable: true }} allowsPictureInPicture startsPictureInPictureAutomatically />
        {!plan && !error && (
          <Animated.View entering={FadeIn.duration(motion.enter)} style={styles.overlay}>
            <ActivityIndicator color={WHITE} />
            <AppText variant="bodyStrong" color={WHITE}>Preparing stream…</AppText>
            <AppText variant="caption" color={MUTED} center>The first play of a large file can take up to a minute.</AppText>
          </Animated.View>
        )}
        {error && (
          <View style={styles.overlay}>
            <AppText color={WHITE} center>{error}</AppText>
            <Button title="Retry" icon={RefreshCw} variant="secondary" onPress={() => setAttempt((n) => n + 1)} />
          </View>
        )}
      </View>
      {!landscape && (
        <ScrollView contentContainerStyle={[styles.info, { paddingBottom: insets.bottom + space.xl }]}>
          {resumed > 0 && (
            <Animated.View entering={FadeInDown.duration(motion.enter).reduceMotion(ReduceMotion.System)} style={styles.resume}>
              <AppText variant="caption" color={WHITE} style={{ flex: 1 }}>Resumed at {fmtDuration(resumed)}</AppText>
              <Pressy onPress={() => { player.currentTime = 0; setResumed(0); }} accessibilityLabel="Start over" style={styles.startOver}>
                <RotateCcw size={16} color="#FB7185" /><AppText variant="captionStrong" color="#FB7185">Start over</AppText>
              </Pressy>
            </Animated.View>
          )}
          {mode && (
            <View style={styles.badges}>
              <View style={styles.badge}><mode.icon size={14} color="#FB7185" /><AppText variant="captionStrong" color="#FB7185">{mode.label}{plan?.encoder ? ` · ${plan.encoder === 'h264_mediacodec' ? 'hardware' : 'software'}` : ''}</AppText></View>
              {!!plan?.subtitles.length && <View style={styles.badge}><Captions size={14} color={MUTED} /><AppText variant="caption" color={MUTED}>{plan.subtitles.length} subtitle track{plan.subtitles.length > 1 ? 's' : ''}</AppText></View>}
            </View>
          )}
          {mode && <AppText variant="caption" color={MUTED}>{mode.hint}</AppText>}
          {file && <AppText variant="caption" color={MUTED}>{fmtBytes(file.size)} · {file.ext.toUpperCase()}{plan?.duration ? ` · ${fmtDuration(plan.duration)}` : ''}</AppText>}
          {file && <Button title="Details" icon={Info} variant="secondary" onPress={() => router.push({ pathname: '/info/[id]', params: { id: String(file.id) } })} />}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.xs, paddingBottom: space.xs },
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.72)', alignItems: 'center', justifyContent: 'center', gap: space.md, padding: space.xl },
  info: { padding: space.lg, gap: space.md },
  resume: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#181818', borderRadius: radius.sm, paddingLeft: space.lg },
  startOver: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 48, paddingHorizontal: space.lg },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.xs, backgroundColor: 'rgba(225,29,72,0.14)', paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill },
});
