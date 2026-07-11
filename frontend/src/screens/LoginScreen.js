import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Callout, Field, Icon, LogoMark, Wordmark } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { apiError } from "../api/client";
import { colors, spacing } from "../theme";

// Value props reduce first-visit anxiety and build desire before the ask.
const VALUE_PROPS = [
  { icon: "flash", set: "ion", text: "Real-time snake drafts with a live clock" },
  { icon: "stats-chart", set: "ion", text: "Live scoring on every real match" },
  { icon: "people", set: "ion", text: "Private leagues with your crew" },
];

export default function LoginScreen({ navigation }) {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit() {
    setError("");
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (e) {
      setError(apiError(e, "Login failed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: spacing.xl }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Hero — the primacy moment */}
          <View style={{ alignItems: "center", marginBottom: spacing.xl }}>
            <LogoMark size={72} />
            <View style={{ height: spacing.lg }} />
            <Wordmark size={28} />
            <Text style={{ color: colors.textMuted, fontSize: 15, fontWeight: "600", marginTop: spacing.sm, textAlign: "center" }}>
              Draft. Compete. Dominate the net.
            </Text>
          </View>

          {/* Value props */}
          <View style={{ marginBottom: spacing.xl, gap: spacing.md }}>
            {VALUE_PROPS.map((v) => (
              <View key={v.text} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <View style={{ width: 34, height: 34, borderRadius: 999, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
                  <Icon name={v.icon} set={v.set} size={17} color={colors.primary} />
                </View>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600", flex: 1 }}>{v.text}</Text>
              </View>
            ))}
          </View>

          {/* Form */}
          <Field
            label="Email"
            icon="mail-outline"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder="you@example.com"
          />
          <Field
            label="Password"
            icon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
          />

          {error ? <Callout tone="danger">{error}</Callout> : null}

          <Button title="Log In" icon="arrow-forward" onPress={onSubmit} loading={loading} size="lg" />
          <View style={{ height: spacing.md }} />
          <Button title="Create Account" variant="ghost" onPress={() => navigation.navigate("Signup")} />
          <Button
            title="Forgot password?"
            variant="link"
            style={{ marginTop: spacing.xs, alignSelf: "center" }}
            fullWidth={false}
            onPress={() => navigation.navigate("Reset")}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
