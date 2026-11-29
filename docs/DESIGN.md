# Pocket Media — Design system (app + web)

Source: `ui-ux-pro-max` skill (`design-system/pocket-media/MASTER.md`, `tokens.json`, query
"photo video gallery app minimal dark", dials variance 2 / motion 4 / density 4) combined with the
`mobile-app-ui-design` skill rules. Style: **Minimalism & Swiss Style**, pure black and white (monochrome) with iOS-style glass on floating bars.

## Tokens (monochrome)
| Token | Dark (default) | Light | Notes |
|---|---|---|---|
| background | `#000000` | `#FFFFFF` | |
| surface (card) | `#0B0B0B` | `#FAFAFA` | |
| surfaceMuted | `#161616` | `#F0F0F0` | chips, inputs |
| text | `#FAFAFA` | `#0A0A0A` | |
| textMuted | `#A3A3A3` | `#5C5C5C` | at least 4.5:1 on the background in both themes |
| border | `#262626` | `#E5E5E5` | |
| accent | `#FAFAFA` | `#0A0A0A` | primary CTA, active tab, play: the inverse of the background |
| onAccent | `#0A0A0A` | `#FFFFFF` | |
| danger / success | same as text | same as text | meaning comes from an icon, a label or a shape, never only colour |

Status uses shapes: a filled dot means online, a grey dot means connecting, a ring means offline.

## Typography (Inter, 4 sizes, 2 weights)
`title 28/34 semibold` · `heading 20/26 semibold` · `body 16/24 regular` · `caption 13/18 regular`.
Numbers (sizes, durations, battery) use tabular figures.

## Spacing, radius, elevation
- 8-pt grid: 4, 8, 12, 16, 24, 32, 48. Screen gutter 16 (phone) / 24 (tablet). Card padding 16–24.
- Radius: 12 controls, 16 cards, 24 sheets, full for pills.
- Shadows: soft, tinted to the background; dark mode uses surface contrast instead of shadows.

## Motion
None. Micro-animations were removed on request: press feedback is an instant opacity dim (0.55) and screens use
the platform's default transitions.

## Glass
`Glass` component: on iOS 26+ it renders `expo-glass-effect` (Liquid Glass); elsewhere an `expo-blur` BlurView
(Android 12+ uses the Dimezis blur) with a translucent overlay. It is used on the floating tab bar, the mini player,
toasts, the scanner and viewer bars, and the video controls.

## Host vs client
- **Host** (Android): a dashboard. It has a solid **HOST** badge, the QR code, connected phones, battery and
  storage, and no tabs.
- **Client**: media-first tabs (Home, Photos, Videos, Audio, More). It has an outlined **CLIENT** badge and the
  host's name, battery and free space at the top of Home.

## Icons
Lucide (`lucide-react-native`), stroke 2, sizes 16 / 20 / 24, outline style everywhere; filled only for
the active play state. Icon-only buttons have `accessibilityLabel`; decorative icons are hidden.

## Components
Button (primary / secondary / ghost / danger), IconButton (48 dp target), Card, Chip, SegmentedControl,
ListRow, Thumb, EmptyState (icon + title + guidance + CTA), Sheet, Toast, ProgressBar,
StatTile, MiniPlayer, StatusDot, Glass.

## Pre-delivery checklist (from `pro-rules.md`)
- [ ] No emoji icons; one icon family/stroke; icon sizes from tokens
- [ ] Press feedback on every tappable, no layout shift; disabled states clear
- [ ] Touch targets ≥ 48 dp; safe areas respected; content not hidden behind tab bar/mini player
- [ ] Text contrast ≥ 4.5:1 in dark **and** light; borders visible in both
- [ ] Largest font size works without breaking layouts
- [ ] Screen reader labels and order; colour never the only indicator
- [ ] Tested on small phone (375 pt), large phone, tablet, landscape
