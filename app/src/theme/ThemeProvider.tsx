import * as SecureStore from 'expo-secure-store';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { palette, type Colors } from './tokens';

export type ThemePref = 'system' | 'light' | 'dark';
type Theme = { colors: Colors; dark: boolean; pref: ThemePref; setPref: (p: ThemePref) => void };

const Ctx = createContext<Theme | null>(null);
const KEY = 'pms.theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>('system');
  useEffect(() => {
    SecureStore.getItemAsync(KEY).then((v) => v && setPrefState(v as ThemePref)).catch(() => {});
  }, []);
  const value = useMemo<Theme>(() => {
    const dark = pref === 'system' ? system !== 'light' : pref === 'dark';
    return {
      colors: dark ? palette.dark : palette.light,
      dark,
      pref,
      setPref: (p) => { setPrefState(p); SecureStore.setItemAsync(KEY, p).catch(() => {}); },
    };
  }, [pref, system]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const t = useContext(Ctx);
  if (!t) throw new Error('useTheme outside ThemeProvider');
  return t;
}
