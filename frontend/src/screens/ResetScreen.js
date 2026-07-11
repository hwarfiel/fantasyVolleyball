import React, { useState } from "react";
import { ScrollView, View } from "react-native";
import { Button, Callout, Card, Field, T } from "../components/ui";
import { AuthAPI, apiError } from "../api/client";
import { colors, spacing } from "../theme";

export default function ResetScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function request() {
    setError(""); setMsg(""); setLoading(true);
    try {
      const { data } = await AuthAPI.requestReset(email.trim());
      setMsg(data.dev_token ? `Reset requested. Dev token: ${data.dev_token}` : data.message);
      if (data.dev_token) setToken(data.dev_token);
    } catch (e) { setError(apiError(e)); } finally { setLoading(false); }
  }

  async function confirm() {
    setError(""); setMsg(""); setLoading(true);
    try {
      await AuthAPI.confirmReset(token.trim(), newPassword);
      setMsg("Password updated. You can log in now.");
      setTimeout(() => navigation.navigate("Login"), 1200);
    } catch (e) { setError(apiError(e)); } finally { setLoading(false); }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      <T.Muted style={{ marginBottom: spacing.lg }}>
        We'll send a reset token to your email. Enter it below with a new password.
      </T.Muted>

      <Card>
        <T.Overline style={{ marginBottom: spacing.sm }}>Step 1 · Request token</T.Overline>
        <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="you@example.com" />
        <Button title="Request Reset" icon="send" onPress={request} loading={loading} />
      </Card>

      <Card>
        <T.Overline style={{ marginBottom: spacing.sm }}>Step 2 · Set new password</T.Overline>
        <Field label="Reset Token" icon="key-outline" value={token} onChangeText={setToken} autoCapitalize="none" placeholder="Paste your token" />
        <Field label="New Password" icon="lock-closed-outline" value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="At least 8 characters" />
        <Button title="Set New Password" icon="checkmark" onPress={confirm} loading={loading} />
      </Card>

      {msg ? <Callout tone="success">{msg}</Callout> : null}
      {error ? <Callout tone="danger">{error}</Callout> : null}
      <View style={{ height: spacing.xl }} />
    </ScrollView>
  );
}
