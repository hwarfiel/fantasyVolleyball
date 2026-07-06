import React, { useState } from "react";
import { ScrollView, Text } from "react-native";
import { Button, Field, T } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { apiError } from "../api/client";
import { colors, spacing } from "../theme";

export default function SignupScreen() {
  const { signup } = useAuth();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit() {
    setError("");
    if (password.length < 8) {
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
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: spacing.xl, backgroundColor: colors.bg }}>
      <T.H1 style={{ marginBottom: spacing.lg }}>Create Account</T.H1>
      <Field label="Display Name" value={name} onChangeText={setName} placeholder="Your name" />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="you@example.com" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters" />
      {error ? <Text style={{ color: colors.red, marginBottom: spacing.md }}>{error}</Text> : null}
      <Button title="Sign Up" onPress={onSubmit} loading={loading} />
      <T.Muted style={{ textAlign: "center", marginTop: spacing.lg }}>
        By signing up you agree to the Terms of Service and Privacy Policy.
      </T.Muted>
    </ScrollView>
  );
}
