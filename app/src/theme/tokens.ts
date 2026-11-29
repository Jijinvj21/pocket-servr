// Design tokens - see docs/DESIGN.md (ui-ux-pro-max: Minimalism & Swiss, cinema dark + play red).
export const palette = {
  dark: {
    background: '#000000',
    surface: '#0C0C0D',
    surfaceMuted: '#181818',
    text: '#F8FAFC',
    textMuted: '#94A3B8',
    border: '#232326',
    accent: '#E11D48',
    onAccent: '#FFFFFF',
    accentSoft: 'rgba(225,29,72,0.14)',
    danger: '#EF4444',
    success: '#22C55E',
    scrim: 'rgba(0,0,0,0.72)',
  },
  light: {
    background: '#FFFFFF',
    surface: '#F7F7F8',
    surfaceMuted: '#F1F1F3',
    text: '#0F0F23',
    textMuted: '#52525B',
    border: '#E4E4E7',
    accent: '#E11D48',
    onAccent: '#FFFFFF',
    accentSoft: 'rgba(225,29,72,0.08)',
    danger: '#DC2626',
    success: '#16A34A',
    scrim: 'rgba(15,15,35,0.48)',
  },
} as const;

export type Colors = { [K in keyof typeof palette.dark]: string };

/** 8-pt grid. */
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 12, md: 16, lg: 24, pill: 999 } as const;
export const iconSize = { sm: 16, md: 20, lg: 24 } as const;
export const touch = 48; // minimum tap target (dp)

/** One family (Inter), 4 sizes, 2 weights. */
export const font = { regular: 'Inter_400Regular', semibold: 'Inter_600SemiBold' } as const;
export const type = {
  title: { fontFamily: font.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  heading: { fontFamily: font.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 24 },
  bodyStrong: { fontFamily: font.semibold, fontSize: 16, lineHeight: 24 },
  caption: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  captionStrong: { fontFamily: font.semibold, fontSize: 13, lineHeight: 18 },
} as const;
export type TypeVariant = keyof typeof type;

/** Motion tokens (Reanimated). Exits are faster than entries; all respect Reduce Motion. */
export const motion = {
  pressScale: 0.97,
  pressSpring: { damping: 18, stiffness: 420, mass: 0.6 },
  sheetSpring: { damping: 20, stiffness: 220 },
  enter: 280,
  exit: 180,
  stagger: 40,
  maxStagger: 8,
} as const;
