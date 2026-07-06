import React, { useState } from "react";
import { ScrollView, Text } from "react-native";
import { Button, Field, T } from "../components/ui";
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
    <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: spacing.xl, backgroundColor: colors.bg }}>
      <T.H1 style={{ marginBottom: spacing.lg }}>Reset Password</T.H1>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Button title="Request Reset" onPress={request} loading={loading} />
      <T.Muted style={{ marginVertical: spacing.lg }}>Enter the token you received and a new password.</T.Muted>
      <Field label="Reset Token" value={token} onChangeText={setToken} autoCapitalize="none" />
      <Field label="New Password" value={newPassword} onChangeText={setNewPassword} secureTextEntry />
      <Button title="Set New Password" onPress={confirm} loading={loading} />
      {msg ? <Text style={{ color: colors.green, marginTop: spacing.md }}>{msg}</Text> : null}
      {error ? <Text style={{ color: colors.red, marginTop: spacing.md }}>{error}</Text> : null}
    </ScrollView>
  );
}
