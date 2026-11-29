// Design tokens - monochrome (black & white) per the owner's direction; see docs/DESIGN.md.
// Every colour in the app comes from here, so a different palette is a one-file change.
export const palette = {
  dark: {
    background: '#000000',
    surface: '#0B0B0B',
    surfaceMuted: '#161616',
    text: '#FAFAFA',
    textMuted: '#A3A3A3',
    border: '#262626',
    accent: '#FAFAFA',        // primary actions: white on black
    onAccent: '#0A0A0A',
    accentSoft: 'rgba(255,255,255,0.08)',
    danger: '#FAFAFA',        // destructive actions use outline + icon + confirmation, not colour
    success: '#FAFAFA',
    scrim: 'rgba(0,0,0,0.72)',
  },
  light: {
    background: '#FFFFFF',
    surface: '#FAFAFA',
    surfaceMuted: '#F0F0F0',
    text: '#0A0A0A',
    textMuted: '#5C5C5C',
    border: '#E5E5E5',
    accent: '#0A0A0A',        // primary actions: black on white
    onAccent: '#FFFFFF',
    accentSoft: 'rgba(0,0,0,0.05)',
    danger: '#0A0A0A',
    success: '#0A0A0A',
    scrim: 'rgba(0,0,0,0.45)',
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

/** No micro-animations (owner's choice): taps give instant feedback by dimming. */
export const pressedOpacity = 0.55;
