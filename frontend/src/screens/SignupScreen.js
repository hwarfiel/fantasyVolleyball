import React, { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Callout, Field, Icon, ProgressBar, T } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { apiError } from "../api/client";
import { colors, spacing } from "../theme";

export default function SignupScreen({ navigation }) {
  const { signup } = useAuth();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const pwOk = password.length >= 8;

  async function onSubmit() {
    setError("");
    if (!pwOk) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);
    try {
      await signup(email.trim(), password, name.trim() || "Player");
    } catch (e) {
      setError(apiError(e, "Signup failed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: spacing.xl }} keyboardShouldPersistTaps="handled">
          {/* Back */}
          <Pressable
            onPress={() => navigation.goBack()}
            hitSlop={10}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, marginBottom: spacing.xl }}
          >
            <Icon name="chevron-back" size={20} color={colors.textMuted} />
            <Text style={{ color: colors.textMuted, fontWeight: "700" }}>Back</Text>
          </Pressable>

          {/* Goal-gradient: show progress already underway to pull toward completion */}
          <T.Overline style={{ color: colors.primary, marginBottom: spacing.xs }}>Step 1 of 2 · Create account</T.Overline>
          <T.Display style={{ marginBottom: spacing.md }}>Join the league</T.Display>
          <ProgressBar value={1} max={2} style={{ marginBottom: spacing.xl }} />

          <Field label="Display Name" icon="person-outline" value={name} onChangeText={setName} placeholder="Your name" />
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
            placeholder="At least 8 characters"
            helper={password.length > 0 && !pwOk ? undefined : "Use 8+ characters"}
            error={password.length > 0 && !pwOk ? "A little longer — 8 characters minimum" : undefined}
          />

          {error ? <Callout tone="danger">{error}</Callout> : null}

          <Button title="Create Account" icon="arrow-forward" onPress={onSubmit} loading={loading} size="lg" />

          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.lg, marginTop: spacing.lg }}>
            <Trust icon="cash-outline" label="Free forever" />
            <Trust icon="card-outline" label="No credit card" />
          </View>

          <T.Muted style={{ textAlign: "center", marginTop: spacing.lg }}>
            By signing up you agree to the Terms of Service and Privacy Policy.
          </T.Muted>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Trust({ icon, label }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icon name={icon} size={15} color={colors.green} />
      <Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}
