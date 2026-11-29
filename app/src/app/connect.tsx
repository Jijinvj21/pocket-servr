import { Eye, EyeOff, KeyRound, Server, ShieldCheck } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, Card, IconButton } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { normalizeServer, useSession } from '@/lib/session';
import type { Device, ServerInfo } from '@/lib/types';
import { useTheme } from '@/theme/ThemeProvider';
import { motion, radius, space, touch, type } from '@/theme/tokens';

const ERR: Record<string, string> = {
  wrong_pin: 'Wrong PIN. Ask the host for the current PIN.',
  too_many_attempts: 'Too many wrong tries from this device. Wait 10 minutes.',
  locked: 'Sign-in is locked for 15 minutes after many wrong PINs.',
  pin_too_short: 'The PIN must be at least 6 characters.',
  already_set_up: 'Someone just started a session. Join with their PIN.',
  no_pin: 'The session ended. Create a new PIN to start one.',
  network: 'Can’t reach the server. Check the address and your connection.',
};
const deviceName = () => (Platform.OS === 'ios' ? 'iPhone' : String((Platform.constants as { Model?: string }).Model || 'Android phone'));
const enter = (i: number) => FadeInDown.duration(motion.enter).delay(i * motion.stagger).springify().damping(18).reduceMotion(ReduceMotion.System);

export default function Connect() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const session = useSession();
  const [step, setStep] = useState<'server' | 'pin'>('server');
  const [address, setAddress] = useState(session.server);
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [show, setShow] = useState(false);
  const [name, setName] = useState(deviceName());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const create = !!info?.needsSetup;

  const check = async (url = address) => {
    setBusy(true); setError(null);
    try {
      await session.setServer(url);
      const i = await api<ServerInfo>('/server');
      setInfo(i); setStep('pin');
    } catch { setError(ERR.network); } finally { setBusy(false); }
  };
  useEffect(() => { check(session.server); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    setError(null);
    if (create && pin !== pin2) return setError('The two PINs don’t match.');
    setBusy(true);
    try {
      const r = await api<{ device: Device; token: string }>(create ? '/setup' : '/pair', { method: 'POST', body: { pin, name } });
      await session.signIn(r.token, r.device);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'network';
      setError(ERR[code] || 'Couldn’t sign in. Try again.');
      if (code === 'already_set_up' || code === 'no_pin') api<ServerInfo>('/server').then(setInfo).catch(() => {});
      if (!create) setPin('');
    } finally { setBusy(false); }
  };

  const input = [styles.input, type.body, { color: colors.text, backgroundColor: colors.surfaceMuted }];
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.wrap, { paddingTop: insets.top + space.xxxl, paddingBottom: insets.bottom + space.xl }]} keyboardShouldPersistTaps="handled">
        <Animated.View entering={enter(0)} style={styles.brand}>
          <View style={[styles.logo, { backgroundColor: colors.accentSoft }]}><ShieldCheck size={36} color={colors.accent} /></View>
          <AppText variant="title" center>{info?.name || 'Pocket Media'}</AppText>
          <AppText muted center>Your private photos, videos and files</AppText>
        </Animated.View>

        {step === 'server' ? (
          <Animated.View key="server" entering={enter(1)} exiting={FadeOut.duration(motion.exit)}>
            <Card style={styles.card}>
              <Row icon={Server} title="Server address" />
              <AppText variant="caption" muted>The address of your Pocket Media server (the ngrok link or https://your-server-ip:8443).</AppText>
              <TextInput value={address} onChangeText={setAddress} autoCapitalize="none" autoCorrect={false} keyboardType="url" inputMode="url"
                accessibilityLabel="Server address" placeholder="https://…" placeholderTextColor={colors.textMuted} style={input} onSubmitEditing={() => check()} />
              {error && <AppText variant="caption" color={colors.danger} accessibilityLiveRegion="polite">{error}</AppText>}
              <Button title="Continue" loading={busy} onPress={() => check()} />
            </Card>
          </Animated.View>
        ) : (
          <Animated.View key="pin" entering={enter(1)} exiting={FadeOut.duration(motion.exit)}>
            <Card style={styles.card}>
              <Row icon={KeyRound} title={create ? 'Create your PIN' : 'Join with PIN'} />
              <AppText variant="caption" muted>{create
                ? 'Start a session: choose a PIN (6 or more characters). You become the host — others join with the same PIN. When you end the session, everyone is logged out.'
                : 'Type the PIN the host gave you.'}</AppText>
              <View>
                <TextInput value={pin} onChangeText={setPin} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} maxLength={32}
                  textContentType={create ? 'newPassword' : 'password'} autoComplete={create ? 'new-password' : 'current-password'}
                  accessibilityLabel="PIN" placeholder="PIN" placeholderTextColor={colors.textMuted} style={[input, styles.pin]} autoFocus onSubmitEditing={create ? undefined : submit} />
                <View style={styles.eye}><IconButton icon={show ? EyeOff : Eye} label={show ? 'Hide PIN' : 'Show PIN'} color={colors.textMuted} size={20} onPress={() => setShow(!show)} /></View>
              </View>
              {create && (
                <TextInput value={pin2} onChangeText={setPin2} secureTextEntry={!show} autoCapitalize="none" maxLength={32} textContentType="newPassword"
                  accessibilityLabel="Repeat PIN" placeholder="Repeat PIN" placeholderTextColor={colors.textMuted} style={[input, styles.pin]} onSubmitEditing={submit} />
              )}
              <AppText variant="captionStrong" muted>This device</AppText>
              <TextInput value={name} onChangeText={setName} maxLength={40} accessibilityLabel="Device name" style={input} />
              {error && <AppText variant="caption" color={colors.danger} accessibilityLiveRegion="polite">{error}</AppText>}
              <Button title={create ? 'Create PIN and start' : 'Join'} loading={busy} disabled={pin.length < (create ? 6 : 1) || (create && !pin2)} onPress={submit} />
              <Button title="Change server" variant="ghost" onPress={() => { setStep('server'); setError(null); }} />
            </Card>
          </Animated.View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Row({ icon: Icon, title }: { icon: typeof Server; title: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <Icon size={20} color={colors.accent} />
      <AppText variant="heading">{title}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: space.lg, gap: space.xl, maxWidth: 520, width: '100%', alignSelf: 'center' },
  brand: { alignItems: 'center', gap: space.sm },
  logo: { width: 80, height: 80, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  card: { gap: space.md, padding: space.xl },
  input: { minHeight: touch + 8, borderRadius: radius.sm, paddingHorizontal: space.lg },
  pin: { letterSpacing: 4, paddingRight: touch + space.sm },
  eye: { position: 'absolute', right: space.xs, top: 4 },
});
