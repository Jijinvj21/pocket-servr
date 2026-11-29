import { Inter_400Regular, Inter_600SemiBold, useFonts } from '@expo-google-fonts/inter';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useServerSocket } from '@/lib/socket';
import type { Device, ServerInfo } from '@/lib/types';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync().catch(() => {});
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } });

export default function RootLayout() {
  const [fonts] = useFonts({ Inter_400Regular, Inter_600SemiBold });
  const ready = useSession((s) => s.ready);
  useEffect(() => { useSession.getState().load(); }, []);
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
  const token = useSession((s) => s.token);
  const epoch = useSession((s) => s.epoch);
  useServerSocket();
  useEffect(() => { SystemUI.setBackgroundColorAsync(colors.background).catch(() => {}); }, [colors.background]);
  // Who am I (role decides host-only controls) + server name; refreshed after every reconnect.
  useEffect(() => {
    if (!token) return;
    api<{ device: Device }>('/me')
      .then((r) => useSession.getState().set({ me: r.device }))
      .catch((e) => { if (e?.status === 401) useSession.getState().signOut(); }); // session ended while the app was closed
    api<ServerInfo>('/server').then((info) => useSession.getState().set({ info })).catch(() => {});
  }, [token, epoch]);

  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Protected guard={!!token}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="player/[id]" options={{ animation: 'fade', orientation: 'all' }} />
          <Stack.Screen name="viewer" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
          <Stack.Screen name="info/[id]" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetGrabberVisible: true, sheetCornerRadius: 24 }} />
          <Stack.Screen name="doc/[id]" />
          <Stack.Screen name="files" />
          <Stack.Screen name="folders" />
          <Stack.Screen name="search" options={{ animation: 'fade_from_bottom' }} />
          <Stack.Screen name="devices" />
          <Stack.Screen name="settings" />
        </Stack.Protected>
        <Stack.Protected guard={!token}>
          <Stack.Screen name="connect" options={{ animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
