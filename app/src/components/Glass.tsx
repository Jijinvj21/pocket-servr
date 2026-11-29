import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';

const liquid = Platform.OS === 'ios' && isLiquidGlassAvailable();

/**
 * iOS-style glass surface. iOS 26+: Apple's Liquid Glass. Android / older iOS: a frosted blur
 * (real blur on Android 12+) with a translucent monochrome layer so text always stays readable.
 */
export function Glass({ children, style, radius = 24 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number }) {
  const { dark } = useTheme();
  if (liquid) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme={dark ? 'dark' : 'light'} style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.08)' }, style]}>
      <BlurView intensity={dark ? 45 : 60} tint={dark ? 'dark' : 'light'} blurMethod="dimezisBlurViewSdk31Plus" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? 'rgba(12,12,12,0.55)' : 'rgba(255,255,255,0.62)' }]} />
      {children}
    </View>
  );
}
