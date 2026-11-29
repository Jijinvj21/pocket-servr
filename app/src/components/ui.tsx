import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { memo, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { iconSize, pressedOpacity, radius, space, touch, type, type TypeVariant } from '@/theme/tokens';

// ---- text -------------------------------------------------------------------------------------
type AppTextProps = TextProps & { variant?: TypeVariant; muted?: boolean; color?: string; center?: boolean };
export function AppText({ variant = 'body', muted, color, center, style, ...rest }: AppTextProps) {
  const { colors } = useTheme();
  return (
    <Text
      maxFontSizeMultiplier={variant === 'title' || variant === 'heading' ? 1.4 : 1.8}
      style={[type[variant], { color: color ?? (muted ? colors.textMuted : colors.text) }, center && { textAlign: 'center' }, style]}
      {...rest}
    />
  );
}

// ---- pressable: instant dim on press (no animation, no layout shift) ---------------------------
type PressyProps = PressableProps & { style?: StyleProp<ViewStyle>; haptic?: boolean; children?: ReactNode };
export function Pressy({ style, haptic, onPress, disabled, children, ...rest }: PressyProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={(e) => { if (haptic) Haptics.selectionAsync().catch(() => {}); onPress?.(e); }}
      style={({ pressed }) => [style, pressed && { opacity: pressedOpacity }, disabled && { opacity: 0.4 }]}
      {...rest}
    >
      {children}
    </Pressable>
  );
}

// ---- buttons -------------------------------------------------------------------------------------
type ButtonProps = { title: string; onPress?: () => void; icon?: LucideIcon; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; accessibilityHint?: string };
export function Button({ title, onPress, icon: Icon, variant = 'primary', loading, disabled, style, accessibilityHint }: ButtonProps) {
  const { colors } = useTheme();
  const bg = { primary: colors.accent, secondary: colors.surfaceMuted, ghost: 'transparent', danger: 'transparent' }[variant];
  const fg = { primary: colors.onAccent, secondary: colors.text, ghost: colors.text, danger: colors.danger }[variant];
  return (
    <Pressy
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityLabel={title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      style={[styles.button, { backgroundColor: bg }, variant === 'danger' && { borderWidth: 1, borderColor: colors.danger }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <>
          {Icon && <Icon size={iconSize.md} color={fg} strokeWidth={2} />}
          <AppText variant="bodyStrong" color={fg}>{title}</AppText>
        </>
      )}
    </Pressy>
  );
}

export function IconButton({ icon: Icon, label, onPress, color, filled, size = iconSize.lg }: { icon: LucideIcon; label: string; onPress?: () => void; color?: string; filled?: boolean; size?: number }) {
  const { colors } = useTheme();
  return (
    <Pressy onPress={onPress} accessibilityLabel={label} hitSlop={4}
      style={[styles.iconButton, filled && { backgroundColor: colors.surfaceMuted }]}>
      <Icon size={size} color={color ?? colors.text} strokeWidth={2} />
    </Pressy>
  );
}

// ---- surfaces --------------------------------------------------------------------------------------
export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const { colors } = useTheme();
  const base = [styles.card, { backgroundColor: colors.surface, borderColor: colors.border }, style];
  return onPress ? <Pressy onPress={onPress} accessibilityLabel={accessibilityLabel} style={base}>{children}</Pressy> : <View style={base}>{children}</View>;
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressy haptic onPress={onPress} accessibilityLabel={label} accessibilityState={{ selected: !!active }}
      style={[styles.chip, { backgroundColor: active ? colors.accent : colors.surfaceMuted }]}>
      <AppText variant="captionStrong" color={active ? colors.onAccent : colors.text}>{label}</AppText>
    </Pressy>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.surfaceMuted }]} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressy key={o.value} haptic onPress={() => onChange(o.value)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={o.label}
            style={[styles.segment, on && { backgroundColor: colors.surface }]}>
            <AppText variant="captionStrong" muted={!on}>{o.label}</AppText>
          </Pressy>
        );
      })}
    </View>
  );
}

export function StatusDot({ state }: { state: 'online' | 'connecting' | 'offline' }) {
  const { colors } = useTheme();
  const label = state === 'online' ? 'Connected' : state === 'connecting' ? 'Connecting' : 'Offline';
  const dot = state === 'online' ? { backgroundColor: colors.text } : state === 'connecting' ? { backgroundColor: colors.textMuted } : { borderWidth: 1.5, borderColor: colors.text };
  return (
    <View style={styles.row} accessibilityLabel={`Server ${label}`}>
      <View style={[styles.dot, dot]} />
      <AppText variant="caption" muted>{label}</AppText>
    </View>
  );
}

export const ProgressBar = memo(function ProgressBar({ value, height = 4, track }: { value: number; height?: number; track?: string }) {
  const { colors } = useTheme();
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <View style={{ height, borderRadius: height, backgroundColor: track ?? colors.surfaceMuted, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}>
      <View style={{ height, width: `${v * 100}%`, backgroundColor: colors.accent }} />
    </View>
  );
});

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.accentSoft }]}><Icon size={32} color={colors.accent} strokeWidth={2} /></View>
      <AppText variant="heading" center>{title}</AppText>
      {text && <AppText muted center style={{ maxWidth: 320 }}>{text}</AppText>}
      {action}
    </View>
  );
}

export function StatTile({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stat, { backgroundColor: colors.surfaceMuted }]} accessible accessibilityLabel={`${label}: ${value}`}>
      <Icon size={iconSize.md} color={colors.accent} strokeWidth={2} />
      <View style={{ flex: 1 }}>
        <AppText variant="caption" muted numberOfLines={1}>{label}</AppText>
        <AppText variant="bodyStrong" numberOfLines={2} style={{ fontVariant: ['tabular-nums'] }}>{value}</AppText>
      </View>
    </View>
  );
}

/** Large-title header; respects the top safe area. */
export function ScreenHeader({ title, subtitle, right, left }: { title: string; subtitle?: ReactNode; right?: ReactNode; left?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + space.md }]}>
      {left}
      <View style={{ flex: 1 }}>
        <AppText variant="title" numberOfLines={1} accessibilityRole="header">{title}</AppText>
        {typeof subtitle === 'string' ? <AppText variant="caption" muted numberOfLines={1}>{subtitle}</AppText> : subtitle}
      </View>
      {right}
    </View>
  );
}

export const styles = StyleSheet.create({
  button: { minHeight: touch, paddingHorizontal: space.xl, borderRadius: radius.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  iconButton: { width: touch, height: touch, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.lg },
  chip: { minHeight: 36, paddingHorizontal: space.lg, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', padding: space.xs, borderRadius: radius.sm, gap: space.xs },
  segment: { minHeight: 36, paddingHorizontal: space.md, borderRadius: space.sm, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  empty: { alignItems: 'center', gap: space.md, paddingHorizontal: space.xl, paddingVertical: space.xxxl },
  emptyIcon: { width: 72, height: 72, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  stat: { flex: 1, minWidth: 140, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.md },
});
