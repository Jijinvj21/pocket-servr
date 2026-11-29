# Pocket Media — Design system (app + web)

Source: `ui-ux-pro-max` skill (`design-system/pocket-media/MASTER.md`, `tokens.json`, query
"photo video gallery app minimal dark", dials variance 2 / motion 4 / density 4) combined with the
`mobile-app-ui-design` skill rules. Style: **Minimalism & Swiss Style**, cinema dark + play red.

## Tokens
| Token | Dark (default) | Light | Notes |
|---|---|---|---|
| background | `#000000` | `#FFFFFF` | 60% neutral base |
| surface (card) | `#0C0C0D` | `#F7F7F8` | |
| surfaceMuted | `#181818` | `#F1F1F3` | chips, inputs |
| text | `#F8FAFC` | `#0F0F23` | headings 100%, body 80% opacity |
| textMuted | `#94A3B8` | `#52525B` | ≥ 4.5:1 on background in both themes |
| border | `#232326` | `#E4E4E7` | deviation: neutral instead of MASTER indigo `#312E81` for a calmer minimal look |
| accent | `#E11D48` | `#E11D48` | 10% — play, primary CTA, active tab |
| onAccent | `#FFFFFF` | `#FFFFFF` | |
| danger | `#EF4444` | `#DC2626` | always paired with an icon + confirm, never only colour |
| success | `#22C55E` | `#16A34A` | |

## Typography (Inter, 4 sizes, 2 weights)
`title 28/34 semibold` · `heading 20/26 semibold` · `body 16/24 regular` · `caption 13/18 regular`.
Numbers (sizes, durations, battery) use tabular figures.

## Spacing, radius, elevation
- 8-pt grid: 4, 8, 12, 16, 24, 32, 48. Screen gutter 16 (phone) / 24 (tablet). Card padding 16–24.
- Radius: 12 controls, 16 cards, 24 sheets, full for pills.
- Shadows: soft, tinted to the background; dark mode uses surface contrast instead of shadows.

## Motion (Reanimated, UI thread)
| Token | Value | Use |
|---|---|---|
| press | spring scale 0.97, ~120 ms | every tappable (no layout shift) |
| enter | FadeInDown, spring damping 18, ~280 ms | list items / cards (stagger 40 ms, max 8) |
| exit | FadeOut 180 ms | exits faster than enters |
| sheet | spring damping 20 | bottom sheets, mini player |
| shared | 240 ms | tab indicator, toggles |
All motion respects the system *Reduce motion* setting (`ReduceMotion.System`).

## Icons
Lucide (`lucide-react-native`), stroke 2, sizes 16 / 20 / 24, outline style everywhere; filled only for
the active play state. Icon-only buttons have `accessibilityLabel`; decorative icons are hidden.

## Components
Button (primary / secondary / ghost / danger), IconButton (48 dp target), Card, Chip, SegmentedControl,
ListRow, Thumb (shimmer → fade-in), EmptyState (icon + title + guidance + CTA), Sheet, Toast, ProgressBar,
StatTile, MiniPlayer, StatusDot.

## Pre-delivery checklist (from `pro-rules.md`)
- [ ] No emoji icons; one icon family/stroke; icon sizes from tokens
- [ ] Press feedback on every tappable, no layout shift; disabled states clear
- [ ] Touch targets ≥ 48 dp; safe areas respected; content not hidden behind tab bar/mini player
- [ ] Text contrast ≥ 4.5:1 in dark **and** light; borders visible in both
- [ ] Reduced motion + largest font size work without breaking layouts
- [ ] Screen reader labels and order; colour never the only indicator
- [ ] Tested on small phone (375 pt), large phone, tablet, landscape
