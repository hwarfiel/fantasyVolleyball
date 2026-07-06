import React, { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { Button, Field, T } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { apiError } from "../api/client";
import { colors, spacing } from "../theme";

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
    <ScrollView
      contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: spacing.xl, backgroundColor: colors.bg }}
    >
      <Text style={{ fontSize: 40, textAlign: "center" }}>🏐</Text>
      <T.H1 style={{ textAlign: "center", marginBottom: spacing.xs }}>Fantasy Volleyball</T.H1>
      <T.Muted style={{ textAlign: "center", marginBottom: spacing.xl }}>
        Draft. Compete. Dominate the net.
      </T.Muted>

      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="••••••••" />

      {error ? <Text style={{ color: colors.red, marginBottom: spacing.md }}>{error}</Text> : null}

      <Button title="Log In" onPress={onSubmit} loading={loading} />
      <View style={{ height: spacing.md }} />
      <Button title="Create Account" variant="ghost" onPress={() => navigation.navigate("Signup")} />
      <Button title="Forgot password?" variant="ghost" style={{ marginTop: spacing.sm, borderWidth: 0 }} onPress={() => navigation.navigate("Reset")} />
    </ScrollView>
  );
}
