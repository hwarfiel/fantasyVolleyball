// ---------------------------------------------------------------------------
// Fantasy Volleyball — Design Tokens · "Night Court" system
//
// Single source of truth for color, type, spacing, radius, motion & elevation.
// The full rationale lives in /branding/BRANDING.md. Principle in one line:
//   Dark court, bright spike — a focused near-black UI where ONE warm accent
//   pulls the eye to the single action that matters on every screen.
// ---------------------------------------------------------------------------

// --- Raw palette -----------------------------------------------------------
// Named steps only; screens should consume the semantic `colors` map below.
export const palette = {
  // Ink neutrals — a cool, near-black court that lets the accent pop.
  ink900: "#070A11", // deepest — behind everything
  ink800: "#0A0E17", // app background
  ink700: "#0E1420", // nav / headers (a hair lifted from bg)
  ink600: "#131A28", // card surface
  ink500: "#1A2233", // raised surface / inputs
  ink400: "#232E42", // hover / pressed / chips
  line: "#26324A", // hairline borders
  lineSoft: "#18202F", // low-contrast dividers

  // Ember — the signature "spike" accent. Warmth = energy, appetite, action.
  ember600: "#E8461F",
  ember500: "#FF5C35", // primary brand
  ember400: "#FF7A54",
  ember300: "#FFA184",

  // Court — cool cyan support accent for info / secondary highlights.
  cyan500: "#22CFE0",
  cyan400: "#54DEEC",

  // Supporting hues (positions + variety)
  violet400: "#A78BFA",
  gold400: "#F7B84B",
  sky400: "#5B9DF9",
  pink400: "#FF6FA5",

  // Semantic
  green500: "#27D67F",
  red500: "#FB4E5A",
  amber500: "#F7B84B",

  // Text on ink
  white: "#FFFFFF",
  slate050: "#EEF2FB", // primary text
  slate300: "#9DA9C0", // muted text
  slate500: "#63708A", // dim / tertiary text
};

// --- Semantic colors -------------------------------------------------------
export const colors = {
  // Surfaces
  bg: palette.ink800,
  bgDeep: palette.ink900,
  nav: palette.ink700,
  card: palette.ink600,
  cardAlt: palette.ink500,
  cardHi: palette.ink400,
  border: palette.line,
  borderSoft: palette.lineSoft,

  // Text
  text: palette.slate050,
  textMuted: palette.slate300,
  textDim: palette.slate500,
  onPrimary: "#0A0E17", // dark ink on the bright accent = accessible + modern

  // Brand / primary (the "spike")
  primary: palette.ember500,
  primaryDark: palette.ember600,
  primarySoft: "rgba(255,92,53,0.14)", // tinted fill
  primaryBorder: "rgba(255,92,53,0.38)",

  // Cool support accent (the "court")
  accent: palette.cyan500,
  accentSoft: "rgba(34,207,224,0.14)",

  violet: palette.violet400,
  gold: palette.gold400,

  // Semantic
  green: palette.green500,
  greenSoft: "rgba(39,214,127,0.14)",
  red: palette.red500,
  redSoft: "rgba(251,78,90,0.14)",
  yellow: palette.gold400,
  amber: palette.amber500,
  amberSoft: "rgba(247,184,75,0.15)",
  live: palette.red500,
};

// Deterministic accent palette for avatars / team colors.
export const teamColors = [
  palette.ember500,
  palette.cyan500,
  palette.violet400,
  palette.gold400,
  palette.green500,
  palette.sky400,
  palette.pink400,
  palette.red500,
];

export function colorForKey(key = "") {
  let h = 0;
  const s = String(key);
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return teamColors[h % teamColors.length];
}

// --- Spacing (4pt grid) ----------------------------------------------------
export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };

// --- Radius ----------------------------------------------------------------
export const radius = { xs: 6, sm: 10, md: 14, lg: 20, xl: 26, pill: 999 };

// --- Typography ------------------------------------------------------------
// System font stack (SF / Roboto / Segoe) — fast, native, no bundled assets.
// Craft comes from the scale, weight, tracking and tabular numerals.
export const weight = {
  regular: "500",
  medium: "600",
  semibold: "700",
  bold: "800",
  black: "900",
};

export const type = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: "800", letterSpacing: -0.6 },
  h1: { fontSize: 27, lineHeight: 33, fontWeight: "800", letterSpacing: -0.5 },
  h2: { fontSize: 20, lineHeight: 26, fontWeight: "800", letterSpacing: -0.3 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: "700", letterSpacing: -0.1 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: "500" },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: "700" },
  small: { fontSize: 13, lineHeight: 18, fontWeight: "500" },
  overline: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "800",
    letterSpacing: 1.3,
    textTransform: "uppercase",
  },
  stat: {
    fontSize: 34,
    lineHeight: 38,
    fontWeight: "900",
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
  },
  num: { fontVariant: ["tabular-nums"] },
};

// --- Elevation (subtle, dark-friendly; maps to boxShadow on web) -----------
export const shadow = {
  soft: {
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  card: {
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 7,
  },
  glow: (c = colors.primary) => ({
    shadowColor: c,
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  }),
};

// --- Domain labels ---------------------------------------------------------
export const positionColors = {
  PIN: palette.ember500,
  MB: palette.cyan500,
  S: palette.violet400,
  L: palette.gold400,
};

export const positionLabel = {
  PIN: "Pin",
  MB: "Middle",
  S: "Setter",
  L: "Libero",
};

export const proLeagueLabel = {
  MLV: "Major League Volleyball",
  NCAAM: "NCAA D-I Men",
  NCAAW: "NCAA D-I Women",
};

export const proLeagueShort = {
  MLV: "MLV",
  NCAAM: "NCAA-M",
  NCAAW: "NCAA-W",
};
