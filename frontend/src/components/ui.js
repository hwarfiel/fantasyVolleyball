// ---------------------------------------------------------------------------
// Fantasy Volleyball — UI Kit
//
// Composable building blocks that encode the "Night Court" brand and the UX
// psychology used across the app:
//   • One hero action per screen (Von Restorff isolation) → <Button primary>
//   • Goal-gradient / Zeigarnik momentum → <ProgressBar> + progress copy
//   • Loss aversion & nudges → <Callout>
//   • Tactile affordance (feedback increases trust) → <PressableScale>
//   • Recognition over recall → color-coded <PositionBadge>, <Avatar>, icons
// ---------------------------------------------------------------------------

import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons, MaterialCommunityIcons, Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  colors,
  radius,
  spacing,
  shadow,
  type,
  positionColors,
  positionLabel,
  colorForKey,
} from "../theme";

const USE_NATIVE = Platform.OS !== "web";

// --- Icons -----------------------------------------------------------------
const ICON_SETS = { ion: Ionicons, mc: MaterialCommunityIcons, feather: Feather };
export function Icon({ name, set = "ion", size = 20, color = colors.text, style }) {
  const Set = ICON_SETS[set] || Ionicons;
  return <Set name={name} size={size} color={color} style={style} />;
}

// --- Brand -----------------------------------------------------------------
// Coded logo mark: a rounded "court tile" holding the volleyball glyph. Solid
// ember by default (dark-on-bright = accessible + modern), with an `ink`
// variant for subtle placement on dark surfaces.
export function LogoMark({ size = 44, variant = "ember", glow = true }) {
  const r = Math.round(size * 0.3);
  const inner = Math.round(size * 0.62);
  const ember = variant === "ember";
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: r,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: ember ? colors.primary : colors.card,
          borderWidth: ember ? 0 : 1,
          borderColor: colors.border,
        },
        ember && glow && shadow.glow(colors.primary),
      ]}
    >
      <MaterialCommunityIcons
        name="volleyball"
        size={inner}
        color={ember ? colors.onPrimary : colors.primary}
      />
    </View>
  );
}

export function Wordmark({ size = 22, color = colors.text }) {
  return (
    <Text style={{ fontSize: size, fontWeight: "800", letterSpacing: -0.5, color }}>
      Fantasy<Text style={{ color: colors.primary }}> Volleyball</Text>
    </Text>
  );
}

export function BrandLockup({ markSize = 44, wordSize = 21, tagline, style }) {
  return (
    <View style={[{ flexDirection: "row", alignItems: "center", gap: spacing.md }, style]}>
      <LogoMark size={markSize} />
      <View>
        <Wordmark size={wordSize} />
        {tagline ? (
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "600", marginTop: 1 }}>
            {tagline}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

// --- Tactile pressable (spring scale on press) -----------------------------
export function PressableScale({
  children,
  onPress,
  onLongPress,
  disabled,
  style,
  scaleTo = 0.97,
  hitSlop,
  accessibilityLabel,
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: USE_NATIVE, speed: 50, bounciness: 0 }).start();
  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={disabled ? undefined : onPress}
        onLongPress={onLongPress}
        onPressIn={() => !disabled && to(scaleTo)}
        onPressOut={() => to(1)}
        disabled={disabled}
        hitSlop={hitSlop}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

// --- Layout ----------------------------------------------------------------
export function Screen({ children, style, padded = true }) {
  return <View style={[styles.screen, padded && { padding: spacing.lg }, style]}>{children}</View>;
}

// In-screen header (used where we hide the navigator chrome) with safe-area top.
export function ScreenHeader({ title, subtitle, left, right, brand, style }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.screenHeader, { paddingTop: insets.top + spacing.sm }, style]}>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        {brand ? <LogoMark size={38} /> : left}
        <View style={{ flex: 1 }}>
          {title ? <Text style={styles.screenTitle}>{title}</Text> : null}
          {subtitle ? <Text style={styles.screenSubtitle}>{subtitle}</Text> : null}
        </View>
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, variant = "default", onPress, padded = true }) {
  const variantStyle =
    variant === "elevated"
      ? [styles.card, shadow.card]
      : variant === "tonal"
      ? [styles.card, { backgroundColor: colors.cardAlt, borderColor: colors.border }]
      : variant === "accent"
      ? [styles.card, { backgroundColor: colors.primarySoft, borderColor: colors.primaryBorder }]
      : styles.card;
  const inner = <View style={[variantStyle, !padded && { padding: 0 }, style]}>{children}</View>;
  if (onPress) {
    return (
      <PressableScale onPress={onPress} scaleTo={0.985}>
        {inner}
      </PressableScale>
    );
  }
  return inner;
}

// --- Button ----------------------------------------------------------------
const BTN_SIZES = {
  sm: { paddingVertical: 9, paddingHorizontal: 14, fontSize: 13, gap: 6, icon: 16 },
  md: { paddingVertical: 14, paddingHorizontal: 18, fontSize: 15, gap: 8, icon: 18 },
  lg: { paddingVertical: 17, paddingHorizontal: 22, fontSize: 16, gap: 8, icon: 20 },
};

export function Button({
  title,
  onPress,
  loading,
  disabled,
  variant = "primary",
  size = "md",
  icon,
  iconSet = "ion",
  fullWidth = true,
  style,
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v) =>
    Animated.spring(scale, { toValue: v, useNativeDriver: USE_NATIVE, speed: 50, bounciness: 0 }).start();
  const s = BTN_SIZES[size] || BTN_SIZES.md;
  const isDisabled = disabled || loading;

  const kind =
    variant === "primary"
      ? { bg: colors.primary, fg: colors.onPrimary, border: "transparent", glow: true }
      : variant === "secondary"
      ? { bg: colors.cardHi, fg: colors.text, border: colors.border }
      : variant === "danger"
      ? { bg: colors.redSoft, fg: colors.red, border: "transparent" }
      : variant === "ghost"
      ? { bg: "transparent", fg: colors.text, border: colors.border }
      : { bg: "transparent", fg: colors.primary, border: "transparent" }; // link

  return (
    <Animated.View
      style={[
        fullWidth ? { alignSelf: "stretch" } : { alignSelf: "flex-start" },
        { transform: [{ scale }] },
        kind.glow && !isDisabled && shadow.glow(colors.primary),
        style,
      ]}
    >
      <Pressable
        onPress={isDisabled ? undefined : onPress}
        onPressIn={() => !isDisabled && to(0.97)}
        onPressOut={() => to(1)}
        disabled={isDisabled}
        accessibilityRole="button"
        style={[
          styles.btn,
          {
            paddingVertical: s.paddingVertical,
            paddingHorizontal: s.paddingHorizontal,
            backgroundColor: kind.bg,
            borderColor: kind.border,
            borderWidth: kind.border === "transparent" ? 0 : 1,
            opacity: isDisabled ? 0.45 : 1,
            gap: s.gap,
          },
        ]}
      >
        {loading ? (
          <ActivityIndicator color={kind.fg} />
        ) : (
          <>
            {icon ? <Icon name={icon} set={iconSet} size={s.icon} color={kind.fg} /> : null}
            <Text style={{ color: kind.fg, fontWeight: "800", fontSize: s.fontSize, letterSpacing: 0.2 }}>
              {title}
            </Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

// --- Field -----------------------------------------------------------------
export function Field({ label, error, helper, icon, iconSet = "ion", right, style, ...props }) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.red : focused ? colors.primary : colors.border;
  return (
    <View style={[{ marginBottom: spacing.md }, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View
        style={[
          styles.inputWrap,
          { borderColor, backgroundColor: focused ? colors.cardHi : colors.cardAlt },
        ]}
      >
        {icon ? <Icon name={icon} set={iconSet} size={18} color={focused ? colors.primary : colors.textDim} /> : null}
        <TextInput
          placeholderTextColor={colors.textDim}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={styles.input}
          {...props}
        />
        {right}
      </View>
      {error ? (
        <Text style={styles.fieldError}>{error}</Text>
      ) : helper ? (
        <Text style={styles.fieldHelper}>{helper}</Text>
      ) : null}
    </View>
  );
}

// --- Search bar ------------------------------------------------------------
export function SearchBar({ value, onChangeText, placeholder = "Search…", style, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View
      style={[
        styles.inputWrap,
        {
          borderColor: focused ? colors.primary : colors.border,
          backgroundColor: focused ? colors.cardHi : colors.cardAlt,
        },
        style,
      ]}
    >
      <Icon name="search" size={17} color={focused ? colors.primary : colors.textDim} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textDim}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, { paddingVertical: 10 }]}
        {...props}
      />
      {value ? (
        <Pressable onPress={() => onChangeText("")} hitSlop={10}>
          <Icon name="close-circle" size={18} color={colors.textDim} />
        </Pressable>
      ) : null}
    </View>
  );
}

// --- Segmented control / chips ---------------------------------------------
export function Segmented({ options, value, onChange, style }) {
  // options: [{ key, label }] or [key, label] tuples
  const norm = options.map((o) => (Array.isArray(o) ? { key: o[0], label: o[1] } : o));
  return (
    <View style={[styles.segment, style]}>
      {norm.map((o) => {
        const active = value === o.key;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            style={[styles.segmentItem, active && styles.segmentItemActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, active, onPress, color = colors.primary, icon, iconSet = "ion" }) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        {
          backgroundColor: active ? color : colors.card,
          borderColor: active ? color : colors.border,
        },
      ]}
    >
      {icon ? <Icon name={icon} set={iconSet} size={13} color={active ? colors.onPrimary : colors.textMuted} /> : null}
      <Text
        style={{
          color: active ? colors.onPrimary : colors.textMuted,
          fontWeight: "700",
          fontSize: 12.5,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// --- Progress (goal-gradient motivator) ------------------------------------
export function ProgressBar({ value = 0, max = 1, color = colors.primary, height = 8, style }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <View style={[{ height, backgroundColor: colors.cardHi, borderRadius: 999, overflow: "hidden" }, style]}>
      <View style={{ width: `${pct * 100}%`, height: "100%", backgroundColor: color, borderRadius: 999 }} />
    </View>
  );
}

// --- Stat block (numbers are the hero) -------------------------------------
export function StatBlock({ value, label, color = colors.text, align = "flex-start", style }) {
  return (
    <View style={[{ alignItems: align === "center" ? "center" : "flex-start" }, style]}>
      <Text style={[type.stat, { color }]}>{value}</Text>
      <Text style={[type.overline, { color: colors.textMuted, marginTop: 2 }]}>{label}</Text>
    </View>
  );
}

// --- Avatar (recognition) --------------------------------------------------
export function Avatar({ name = "?", size = 40, color, style }) {
  const bg = color || colorForKey(name);
  const initials = String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size * 0.3,
          backgroundColor: bg + "26",
          borderWidth: 1,
          borderColor: bg + "55",
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}
    >
      <Text style={{ color: bg, fontWeight: "800", fontSize: size * 0.4 }}>{initials || "?"}</Text>
    </View>
  );
}

// --- Tags / badges / status ------------------------------------------------
export function Tag({ label, color = colors.textMuted, solid, icon, iconSet = "ion", style }) {
  return (
    <View
      style={[
        styles.tag,
        solid
          ? { backgroundColor: color }
          : { backgroundColor: color + "1F", borderWidth: 1, borderColor: color + "40" },
        style,
      ]}
    >
      {icon ? <Icon name={icon} set={iconSet} size={11} color={solid ? colors.onPrimary : color} /> : null}
      <Text style={{ color: solid ? colors.onPrimary : color, fontSize: 10.5, fontWeight: "800", letterSpacing: 0.4 }}>
        {String(label).toUpperCase()}
      </Text>
    </View>
  );
}

export function PositionBadge({ position }) {
  const c = positionColors[position] || colors.textMuted;
  return <Tag label={positionLabel[position] || position} color={c} />;
}

export function LiveDot({ color = colors.live, size = 8 }) {
  const pulse = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: USE_NATIVE }),
        Animated.timing(pulse, { toValue: 0.3, duration: 700, useNativeDriver: USE_NATIVE }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View
      style={{ width: size, height: size, borderRadius: size, backgroundColor: color, opacity: pulse }}
    />
  );
}

export function StatusPill({ status }) {
  const map = {
    live: { c: colors.live, label: "Live" },
    final: { c: colors.textMuted, label: "Final" },
    scheduled: { c: colors.accent, label: "Upcoming" },
  };
  const { c, label } = map[status] || { c: colors.textMuted, label: status };
  return (
    <View style={[styles.pill, { borderColor: c + "66", backgroundColor: c + "14" }]}>
      {status === "live" ? <LiveDot color={c} /> : null}
      <Text style={{ color: c, fontSize: 10.5, fontWeight: "800", letterSpacing: 0.5 }}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
}

// --- Callout (nudges: info / success / warn / danger) ----------------------
export function Callout({ tone = "info", title, children, icon, iconSet = "ion", action, style }) {
  const map = {
    info: { c: colors.accent, bg: colors.accentSoft, icon: "information-circle" },
    success: { c: colors.green, bg: colors.greenSoft, icon: "checkmark-circle" },
    warn: { c: colors.amber, bg: colors.amberSoft, icon: "alert-circle" },
    danger: { c: colors.red, bg: colors.redSoft, icon: "warning" },
  };
  const t = map[tone] || map.info;
  return (
    <View style={[styles.callout, { backgroundColor: t.bg, borderColor: t.c + "40" }, style]}>
      <Icon name={icon || t.icon} set={iconSet} size={20} color={t.c} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={{ color: colors.text, fontWeight: "800", fontSize: 14, marginBottom: 2 }}>{title}</Text> : null}
        {typeof children === "string" ? (
          <Text style={{ color: colors.textMuted, fontSize: 13, lineHeight: 18 }}>{children}</Text>
        ) : (
          children
        )}
        {action ? <View style={{ marginTop: spacing.sm }}>{action}</View> : null}
      </View>
    </View>
  );
}

// --- Empty state -----------------------------------------------------------
export function EmptyState({ icon = "planet-outline", iconSet = "ion", title, subtitle, action, style }) {
  return (
    <View style={[styles.empty, style]}>
      <View style={styles.emptyIcon}>
        <Icon name={icon} set={iconSet} size={30} color={colors.primary} />
      </View>
      {title ? <Text style={styles.emptyTitle}>{title}</Text> : null}
      {subtitle ? <Text style={styles.emptySubtitle}>{subtitle}</Text> : null}
      {action ? <View style={{ marginTop: spacing.lg, alignSelf: "stretch" }}>{action}</View> : null}
    </View>
  );
}

// --- Section header --------------------------------------------------------
export function SectionHeader({ title, actionLabel, onAction, style }) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={{ color: colors.primary, fontWeight: "700", fontSize: 13 }}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Divider({ style }) {
  return <View style={[{ height: 1, backgroundColor: colors.borderSoft }, style]} />;
}

// --- Loading / feedback ----------------------------------------------------
export function Loading({ label }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} size="large" />
      {label ? <Text style={{ color: colors.textMuted, marginTop: spacing.md, fontWeight: "600" }}>{label}</Text> : null}
    </View>
  );
}

export function Empty({ text }) {
  return (
    <View style={styles.center}>
      <Text style={{ color: colors.textMuted }}>{text}</Text>
    </View>
  );
}

// --- Typography ------------------------------------------------------------
export const T = {
  Display: (p) => <Text {...p} style={[type.display, { color: colors.text }, p.style]} />,
  H1: (p) => <Text {...p} style={[type.h1, { color: colors.text }, p.style]} />,
  H2: (p) => <Text {...p} style={[type.h2, { color: colors.text }, p.style]} />,
  Title: (p) => <Text {...p} style={[type.title, { color: colors.text }, p.style]} />,
  Body: (p) => <Text {...p} style={[type.body, { color: colors.text }, p.style]} />,
  Strong: (p) => <Text {...p} style={[type.bodyStrong, { color: colors.text }, p.style]} />,
  Muted: (p) => <Text {...p} style={[type.small, { color: colors.textMuted }, p.style]} />,
  Overline: (p) => <Text {...p} style={[type.overline, { color: colors.textMuted }, p.style]} />,
};

// --- Styles ----------------------------------------------------------------
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  screenHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  screenTitle: { color: colors.text, fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  screenSubtitle: { color: colors.textMuted, fontSize: 13, fontWeight: "600", marginTop: 1 },

  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },

  btn: {
    borderRadius: radius.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },

  label: { color: colors.textMuted, marginBottom: spacing.xs, fontSize: 13, fontWeight: "700" },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
  },
  input: { flex: 1, color: colors.text, paddingVertical: 13, fontSize: 15, fontWeight: "500" },
  fieldError: { color: colors.red, fontSize: 12, fontWeight: "600", marginTop: spacing.xs },
  fieldHelper: { color: colors.textDim, fontSize: 12, marginTop: spacing.xs },

  segment: {
    flexDirection: "row",
    backgroundColor: colors.cardAlt,
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  segmentItem: { flex: 1, paddingVertical: 9, borderRadius: radius.sm, alignItems: "center" },
  segmentItemActive: { backgroundColor: colors.primary },
  segmentText: { color: colors.textMuted, fontWeight: "700", fontSize: 13 },
  segmentTextActive: { color: colors.onPrimary },

  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },

  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    alignSelf: "flex-start",
  },

  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignSelf: "flex-start",
  },

  callout: {
    flexDirection: "row",
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: spacing.md,
  },

  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  emptyIcon: {
    width: 68,
    height: 68,
    borderRadius: 999,
    backgroundColor: colors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.lg,
  },
  emptyTitle: { color: colors.text, fontSize: 18, fontWeight: "800", textAlign: "center", marginBottom: spacing.xs },
  emptySubtitle: { color: colors.textMuted, fontSize: 14, textAlign: "center", lineHeight: 20, maxWidth: 300 },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.md,
  },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: "800", letterSpacing: -0.3 },

  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
});
