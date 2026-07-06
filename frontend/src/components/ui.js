import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { colors, radius, spacing, positionColors, positionLabel } from "../theme";

export function Screen({ children, style }) {
  return <View style={[styles.screen, style]}>{children}</View>;
}

export function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Button({ title, onPress, loading, disabled, variant = "primary", style }) {
  const bg =
    variant === "primary" ? colors.primary : variant === "ghost" ? "transparent" : colors.cardAlt;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 },
        variant === "ghost" && { borderWidth: 1, borderColor: colors.border },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <Text style={[styles.buttonText, variant === "ghost" && { color: colors.text }]}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({ label, ...props }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        {...props}
      />
    </View>
  );
}

export function PositionBadge({ position }) {
  return (
    <View style={[styles.badge, { backgroundColor: (positionColors[position] || colors.border) + "33" }]}>
      <Text style={[styles.badgeText, { color: positionColors[position] || colors.text }]}>
        {positionLabel[position] || position}
      </Text>
    </View>
  );
}

export function StatusPill({ status }) {
  const map = {
    live: colors.red,
    final: colors.textMuted,
    scheduled: colors.accent,
  };
  const c = map[status] || colors.textMuted;
  return (
    <View style={[styles.pill, { borderColor: c }]}>
      <Text style={[styles.pillText, { color: c }]}>{status.toUpperCase()}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.primary} size="large" />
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

export const T = {
  H1: (p) => <Text {...p} style={[styles.h1, p.style]} />,
  H2: (p) => <Text {...p} style={[styles.h2, p.style]} />,
  Body: (p) => <Text {...p} style={[styles.body, p.style]} />,
  Muted: (p) => <Text {...p} style={[styles.muted, p.style]} />,
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: spacing.lg },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  button: {
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  label: { color: colors.textMuted, marginBottom: spacing.xs, fontSize: 13, fontWeight: "600" },
  input: {
    backgroundColor: colors.cardAlt,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 15,
  },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, alignSelf: "flex-start" },
  badgeText: { fontSize: 11, fontWeight: "700" },
  pill: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radius.pill, borderWidth: 1 },
  pillText: { fontSize: 10, fontWeight: "800" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.xl },
  h1: { color: colors.text, fontSize: 26, fontWeight: "800" },
  h2: { color: colors.text, fontSize: 18, fontWeight: "700" },
  body: { color: colors.text, fontSize: 15 },
  muted: { color: colors.textMuted, fontSize: 13 },
});
