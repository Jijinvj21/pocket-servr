import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Glass } from '@/components/Glass';
import { AppText, Button, IconButton } from '@/components/ui';
import { ApiError } from '@/lib/api';
import { joinHost, parseJoin } from '@/lib/join';
import { radius, space } from '@/theme/tokens';

/** Scan the host's QR code to join (like Xender). */
export default function Scan() {
  const insets = useSafeAreaInsets();
  const [perm, ask] = useCameraPermissions();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('Point the camera at the QR code on the host’s phone.');
  const handled = useRef(false);

  const onScan = async (data: string) => {
    if (handled.current) return;
    const j = parseJoin(data);
    if (!j) { setMsg('That’s not a Pocket Media code. On the host phone tap Host → Start hosting.'); return; }
    handled.current = true;
    setBusy(true); setMsg('Joining…');
    try {
      await joinHost(j.base, j.key); // connected: the root layout switches to the host’s library
    } catch (e) {
      handled.current = false;
      setBusy(false);
      setMsg(e instanceof ApiError && e.code === 'bad_key' ? 'This code is from an old session. Ask the host for the current code.'
        : 'Can’t reach the host. Connect to the same Wi-Fi as the host phone.');
    }
  };

  return (
    <View style={styles.screen}>
      {perm?.granted ? (
        <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={busy ? undefined : (r) => onScan(r.data)} />
      ) : (
        <View style={styles.center}>
          <AppText color="#FAFAFA" center>Pocket Media needs the camera to scan the host’s QR code.</AppText>
          <Button title="Allow camera" onPress={ask} />
        </View>
      )}
      <View style={[styles.frame, { top: insets.top + 120 }]} pointerEvents="none" accessibilityElementsHidden />
      <Glass radius={0} style={[styles.top, { paddingTop: insets.top + space.xs }]}>
        <IconButton icon={X} label="Close scanner" color="#FAFAFA" onPress={() => (router.canGoBack() ? router.back() : router.replace('/start'))} />
        <AppText variant="bodyStrong" color="#FAFAFA">Scan to join</AppText>
      </Glass>
      <Glass radius={radius.md} style={[styles.hint, { bottom: insets.bottom + space.xl }]}>
        <View style={styles.hintRow}>
          {busy && <ActivityIndicator color="#FAFAFA" />}
          <AppText color="#FAFAFA" center style={{ flex: 1 }} accessibilityLiveRegion="polite">{msg}</AppText>
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, padding: space.xl },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.xs, paddingBottom: space.sm },
  frame: { position: 'absolute', alignSelf: 'center', width: 240, height: 240, borderRadius: radius.lg, borderWidth: 2, borderColor: 'rgba(250,250,250,0.9)' },
  hint: { position: 'absolute', left: space.lg, right: space.lg, padding: space.lg },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
});
