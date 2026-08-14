# 🏐 Fantasy Volleyball — Brand Guide

**System name:** _Night Court_ · **Version 1.0**

The single source of truth for how Fantasy Volleyball looks, sounds, and behaves.
Design tokens here are mirrored 1:1 in [`frontend/src/theme.js`](../frontend/src/theme.js);
the components that use them live in [`frontend/src/components/ui.js`](../frontend/src/components/ui.js).

---

## 1. Brand at a glance

> **Dark court, bright spike.** A focused, near-black interface where a single
> warm accent pulls the eye to the one action that matters.

Fantasy Volleyball sits at the intersection of **athletic energy** and
**modern sports-tech precision** — the intensity of a spike with the calm,
confident restraint of a well-made tool.

| | |
|---|---|
| **Positioning** | The fastest, most focused way to play fantasy volleyball. |
| **Personality** | Bold · Precise · Energetic · Confident · Uncluttered |
| **Feels like** | Sleeper's playfulness × Linear's precision × a stadium under lights |
| **Not** | Cluttered, corporate, gimmicky, loud-for-loud's-sake |
| **Tagline** | _Draft. Compete. Dominate the net._ |

### Design principles

1. **One hero per screen.** Every screen funnels to a single primary action. Everything else steps back.
2. **Numbers are the star.** This is a stats game — set scores, points, and ranks are large, tabular, and legible.
3. **Confident darkspace.** Generous breathing room; nothing fights for attention.
4. **Feedback on everything.** Every tap responds. Motion has meaning, never decoration.
5. **Recognition over recall.** Color-coded positions, avatars, and icons let users scan, not read.

---

## 2. Logo

The mark is a **solid volleyball cut by three panel seams** — minimal, geometric,
and recognizable at any size. It sits on a rounded "court tile" in the signature
ember, with a near-black ball (our dark-on-bright signature).

**One outline, everywhere.** The mark is the MaterialCommunityIcons `volleyball`
outline. That is deliberate: the app draws the glyph live via `<LogoMark />`, and
every exported asset — SVG, launcher icon, browser tab — is that same outline, so
the logo on screen and the icon on the home screen are the same shape.

**Geometry**

| | |
|---|---|
| Tile corner radius | 21.9% of tile width (`rx 224` at 1024) |
| Mark size | 52% of tile width, optically centred |
| Tile fill | Ember gradient `#FF8A4D → #FF5C35 (55%) → #EE4A1A`, ~135° |
| Mark fill | `#0A0E17` (`onPrimary` ink) — never white |

**Assets** ([`branding/logo/`](logo/)):

| File | Use |
|------|-----|
| `logomark.svg` | Primary — ember tile + mark. App tiles, avatars, headers. |
| `logomark-plain.svg` | Tile-less mark for inline/tight spaces. Recolor via fill. |
| `wordmark.svg` | Text-only "Fantasy **Volleyball**". |
| `lockup.svg` | Horizontal mark + wordmark. Primary full logo. |
| `app-icon.svg` | 1024×1024 store/launcher icon. |
| `favicon.svg` | 64×64 browser tab. |

**Shipped rasters** ([`frontend/assets/`](../frontend/assets/)) — `icon.png` and
`adaptive-icon.png` (1024), `pwa-512.png`, `pwa-192.png`, `apple-touch-icon.png`
(180), `favicon.png` (48). Regenerate them from the glyph with
[`branding/scripts/render_icons.py`](scripts/render_icons.py) rather than editing
by hand, so they can never drift from the coded mark.

In the app the mark is a coded component — `<LogoMark />` / `<Wordmark />` /
`<BrandLockup />` — so it renders identically on iOS, Android, and web with no
image assets.

**Clear space:** keep at least half the tile's height clear on all sides.
**Minimum size:** mark 24 px; full lockup 120 px wide.

**Don't:** recolor the ember tile · stretch or rotate the mark · add shadows or
outlines to the wordmark · redraw the ball as an outline/ring · place the ember
tile on a busy photo without a scrim · re-typeset the wordmark in another font.

---

## 3. Color

The palette is **90% ink neutrals + one hero accent.** Restraint is the brand.

### Hero — Ember (the "spike")

| Token | Hex | Role |
|-------|-----|------|
| `primary` | `#FF5C35` | The one accent. Primary CTAs, active states, brand. |
| `primaryDark` | `#E8461F` | Pressed / deep fills. |
| `primarySoft` | `rgba(255,92,53,.14)` | Tinted backgrounds, selected rows. |

> **Signature move — dark on bright.** Text/icons on ember are near-black ink
> (`#0A0E17`, token `onPrimary`), not white. It's more legible (≈6.8:1 vs ~2.7:1),
> more accessible, and reads as modern and premium rather than generic.

### Ink neutrals (surfaces & text)

| Token | Hex | Role |
|-------|-----|------|
| `bgDeep` | `#070A11` | Behind everything |
| `bg` | `#0A0E17` | App background |
| `nav` | `#0E1420` | Headers, tab bar, sticky footers |
| `card` | `#131A28` | Card surface |
| `cardAlt` | `#1A2233` | Inputs, raised surfaces |
| `cardHi` | `#232E42` | Hover / pressed / chips |
| `border` | `#26324A` | Hairline borders |
| `text` | `#EEF2FB` | Primary text |
| `textMuted` | `#9DA9C0` | Secondary text |
| `textDim` | `#63708A` | Tertiary / placeholders |

### Support & semantic

| Token | Hex | Role |
|-------|-----|------|
| `accent` (Court cyan) | `#22CFE0` | Info, secondary highlights, links |
| `violet` | `#A78BFA` | Setter position, variety |
| `gold` | `#F7B84B` | Libero, medals, admin |
| `green` | `#27D67F` | Success, wins, positive |
| `red` / `live` | `#FB4E5A` | Live, urgent, loss, destructive |
| `amber` | `#F7B84B` | Warnings, locked slots |

### Position colors (recognition system)

Pin `#FF5C35` (ember) · Middle `#22CFE0` (cyan) · Setter `#A78BFA` (violet) ·
Libero `#F7B84B` (gold). Used everywhere a position appears — badges, avatars,
lineup chips — so users learn to scan by color.

**Accessibility:** body text on `bg` and `card` clears WCAG AA. Never put
`textDim` on `card` for anything essential. Semantic colors are paired with an
icon or label — never color alone.

---

## 4. Typography

System font stack (SF Pro / Roboto / Segoe UI) — instant, native, zero bundled
weight. Craft comes from **scale, weight, tight tracking, and tabular numerals.**

| Style | Size / Line | Weight | Tracking | Use |
|-------|------------|--------|----------|-----|
| Display | 34 / 40 | 800 | −0.6 | Screen heroes |
| H1 | 27 / 33 | 800 | −0.5 | Screen titles |
| H2 | 20 / 26 | 800 | −0.3 | Card / section titles |
| Title | 16 / 22 | 700 | −0.1 | List item titles |
| Body | 15 / 22 | 500 | — | Default text |
| Body Strong | 15 / 22 | 700 | — | Emphasis |
| Small | 13 / 18 | 500 | — | Secondary |
| Overline | 11 / 14 | 800 | +1.3, UPPER | Labels, kickers |
| Stat | 34 / 38 | 900 | −0.5, **tabular** | The big numbers |

**Rules:** one Display/H1 per screen · all scores, points, ranks, timers use
**tabular numerals** so digits don't jump · Overline labels sit above the value
they describe, never below.

---

## 5. Space, shape & elevation

- **Grid:** 4pt base — `xs 4 · sm 8 · md 12 · lg 16 · xl 24 · xxl 32 · xxxl 48`. Screen padding is `lg` (16).
- **Radius:** `sm 10 · md 14 · lg 20 · pill 999`. Cards use `lg`, buttons/inputs `md`, tags/chips `pill`. Nothing sharp.
- **Elevation:** shadows are subtle and dark-friendly (`shadow.soft`, `shadow.card`). The hero button carries a colored `shadow.glow(ember)` so the primary action literally radiates.

---

## 6. Motion

Fast, physical, purposeful.

- **Tap feedback:** everything pressable springs to ~0.97 scale (`<PressableScale>`, `<Button>`). Tactile response builds trust.
- **Live pulse:** the live dot breathes (0.3↔1 opacity, ~700ms) to signal real-time state.
- **Countdown urgency:** the draft clock turns red under 20s — motion + color reinforcing scarcity.
- **Durations:** 150–250ms for feedback; nothing slow enough to wait on. Never animate for decoration.

---

## 7. Iconography

[`@expo/vector-icons`](https://icons.expo.fyi) — Ionicons (UI), MaterialCommunityIcons
(`volleyball`, `medal`), Feather. Line style, consistent weight, `18–24px` in UI.
Icons **reinforce** labels; they rarely replace them. Nav uses filled-on-active,
outline-on-inactive for a clear selected state.

---

## 8. Voice & tone

Confident teammate, not a corporate announcer. Short, active, encouraging.

- **Concise & active:** "Enter Draft Room," not "Click here to proceed to the drafting area."
- **Motivating, with a wink:** "That's points left on the table." · "Leagues are more fun full."
- **Honest under pressure:** errors say what happened and what to do — never blame the user.
- **Sport-native, lightly:** _spike, rally, on the clock, dominate the net_ — seasoning, not a costume.

Capitalization: Title Case for buttons and screen titles; sentence case for body and helper text.

---

## 9. The conversion playbook (UX psychology)

Design choices are deliberate nudges. Each principle below maps to real screens.

| Principle | How it's used | Where |
|-----------|--------------|-------|
| **Von Restorff (isolation)** | Exactly one filled ember CTA per screen; everything else is tonal/ghost. | Every screen |
| **Hick's Law** | Fewer choices, grouped and prioritized; advanced options hidden until needed. | Create League |
| **Fitts's Law** | Big targets; primary actions full-width and in a sticky, thumb-reachable footer. | Create League, Lineup |
| **Goal-gradient / Zeigarnik** | Progress bars + "X of 10 set", "N of 15 filled" pull users to finish. | Roster, Lineup, Signup |
| **Endowed progress** | Signup opens on Step 1 of 2 with the bar already partly filled. | Signup |
| **Loss aversion** | "Empty slots score zero." "Points left on the table." | Roster, Lineup |
| **Scarcity / urgency** | Draft countdown reddens under 20s; "N spots left" before a draft. | Draft, League Detail |
| **Social proof / framing** | Live-match count; "Top 4 make the playoffs" with a visible cutoff line. | Home, Standings |
| **Default bias** | "Recommended" pre-selected on the simpler scoring option. | Create League |
| **Recognition over recall** | Position colors, avatars, status pills — scan, don't read. | Everywhere |
| **Aesthetic-usability** | The polish itself raises perceived trust and usability. | Whole app |

---

## 10. Component reference

All in [`ui.js`](../frontend/src/components/ui.js):

`Button` (primary · secondary · ghost · danger · link) · `Card`
(default · elevated · tonal · accent) · `Field` (focus ring, icon, error/helper) ·
`Segmented` · `Chip` · `ProgressBar` · `StatBlock` · `Avatar` (deterministic color) ·
`Tag` · `PositionBadge` · `StatusPill` + `LiveDot` · `Callout`
(info · success · warn · danger) · `EmptyState` · `SectionHeader` · `ScreenHeader` ·
`LogoMark` / `Wordmark` / `BrandLockup` · `PressableScale` · `Icon` · `T.*` type.

**Buttons** carry the brand: primary is ember with dark ink text and a glow; only
one per view. **Callouts** are the nudge system — reach for `warn`/`danger` to
trigger loss aversion, `info` for scarcity/social proof.

---

## 11. Quick do / don't

**Do** — one ember CTA per screen · dark ink text on ember · tabular numerals for
stats · pair semantic color with an icon/label · let cards breathe.

**Don't** — two primary buttons competing · white text on ember · rainbow accents
(ember is the star) · tiny tap targets · color as the only signal · custom fonts
without reason.

---

_Questions or changes? Tokens live in `theme.js`; update them there and this guide
together so they never drift._
