import React, { useCallback, useState } from "react";
import { Alert, Linking, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Button, Card, T } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { AdminAPI, API_BASE_URL, apiError } from "../api/client";
import { colors, spacing } from "../theme";

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const [stats, setStats] = useState(null);
  const isDev = user?.role === "developer";

  const loadStats = useCallback(async () => {
    if (!isDev) return;
    try {
      const { data } = await AdminAPI.stats();
      setStats(data);
    } catch (e) {
      /* ignore */
    }
  }, [isDev]);

  useFocusEffect(useCallback(() => { loadStats(); }, [loadStats]));

  async function sync() {
    try {
      await AdminAPI.sync();
      Alert.alert("Synced", "Players and matches refreshed from the provider.");
      loadStats();
    } catch (e) {
      Alert.alert("Error", apiError(e));
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      <Card>
        <T.H1>{user?.display_name}</T.H1>
        <T.Muted>{user?.email}</T.Muted>
        <View style={{ flexDirection: "row", marginTop: spacing.sm }}>
          <View style={{ backgroundColor: isDev ? colors.primary : colors.cardAlt, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 }}>
            <Text style={{ color: isDev ? "#fff" : colors.textMuted, fontSize: 12, fontWeight: "700" }}>
              {isDev ? "DEVELOPER" : "MEMBER"}
            </Text>
          </View>
        </View>
      </Card>

      {isDev ? (
        <Card>
          <T.H2 style={{ marginBottom: spacing.md }}>Developer Dashboard</T.H2>
          {stats ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
              <Metric label="Users" value={stats.total_users} />
              <Metric label="Leagues" value={stats.total_leagues} />
              <Metric label="Active" value={stats.active_leagues} />
              <Metric label="Teams" value={stats.total_teams} />
              <Metric label="Players" value={stats.total_players} />
            </View>
          ) : (
            <T.Muted>Loading metrics…</T.Muted>
          )}
          {stats?.most_drafted?.length ? (
            <View style={{ marginTop: spacing.md }}>
              <T.Muted style={{ marginBottom: spacing.xs }}>Most drafted</T.Muted>
              {stats.most_drafted.slice(0, 5).map((p) => (
                <Text key={p.player_id} style={{ color: colors.text }}>
                  {p.name} — {p.times_drafted}×
                </Text>
              ))}
            </View>
          ) : null}
          <Button title="Sync Stats Provider" variant="secondary" onPress={sync} style={{ marginTop: spacing.md }} />
        </Card>
      ) : null}

      <Card>
        <T.H2 style={{ marginBottom: spacing.sm }}>Legal</T.H2>
        <Button title="Privacy Policy" variant="ghost" onPress={() => Linking.openURL(`${API_BASE_URL}/privacy`)} />
        <View style={{ height: spacing.sm }} />
        <Button title="Terms of Service" variant="ghost" onPress={() => Linking.openURL(`${API_BASE_URL}/terms`)} />
      </Card>

      <Button title="Log Out" variant="secondary" onPress={logout} />
    </ScrollView>
  );
}

function Metric({ label, value }) {
  return (
    <View style={{ width: "33%", marginBottom: spacing.md }}>
      <Text style={{ color: colors.primary, fontSize: 26, fontWeight: "900" }}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>{label}</Text>
    </View>
  );
}
