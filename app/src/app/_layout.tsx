import { Inter_400Regular, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Toast } from '@/components/Toast';
import { loadHistory } from '@/lib/history';
import { useSession } from '@/lib/session';
import { useHostStatus } from '@/lib/status';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync().catch(() => {});
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });

export default function RootLayout() {
  const [fonts] = useFonts({ Inter_400Regular, Inter_600SemiBold });
  const ready = useSession((s) => s.ready);
  useEffect(() => { useSession.getState().load(); loadHistory(); }, []);
  useEffect(() => { if (fonts && ready) SplashScreen.hideAsync().catch(() => {}); }, [fonts, ready]);
  if (!fonts || !ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <Root />
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Root() {
  const { colors, dark } = useTheme();
  const mode = useSession((s) => s.mode);
  const hasHost = useSession((s) => !!s.host);
  useHostStatus();
  useEffect(() => { SystemUI.setBackgroundColorAsync(colors.background).catch(() => {}); }, [colors.background]);
  const client = mode === 'client' && hasHost;
  const hosting = mode === 'host';

  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        {/* Client: browsing another phone */}
        <Stack.Protected guard={client} redirectTo={hosting ? '/host' : '/start'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="player/[id]" options={{ orientation: 'all' }} />
          <Stack.Screen name="viewer" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="info/[id]" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true, sheetCornerRadius: 24 }} />
          <Stack.Screen name="doc/[id]" />
          <Stack.Screen name="files" />
          <Stack.Screen name="folders" />
          <Stack.Screen name="search" />
        </Stack.Protected>
        {/* Host: this phone shares its files */}
        <Stack.Protected guard={hosting} redirectTo={client ? '/' : '/start'}>
          <Stack.Screen name="host" />
        </Stack.Protected>
        {/* Choose Host or Join */}
        <Stack.Protected guard={!client && !hosting} redirectTo={hosting ? '/host' : '/'}>
          <Stack.Screen name="start" />
          <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal' }} />
        </Stack.Protected>
        <Stack.Screen name="settings" />
      </Stack>
      <Toast />
    </>
  );
}

/** Shown instead of closing the app when a screen throws: the message helps fix the bug. */
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: '#000' }} contentContainerStyle={{ padding: 24, paddingTop: 72, gap: 16 }}>
      <Text style={{ color: '#FAFAFA', fontSize: 22, fontWeight: '600' }}>Something went wrong</Text>
      <Text selectable style={{ color: '#A3A3A3', fontSize: 13, fontFamily: 'monospace' }}>{String(error?.stack || error?.message || error)}</Text>
      <Pressable onPress={retry} style={{ backgroundColor: '#FAFAFA', borderRadius: 12, padding: 14, alignItems: 'center' }} accessibilityRole="button">
        <Text style={{ color: '#0A0A0A', fontWeight: '600' }}>Try again</Text>
      </Pressable>
    </ScrollView>
  );
}
