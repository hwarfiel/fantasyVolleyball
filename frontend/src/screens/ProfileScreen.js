import React, { useCallback, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Avatar,
  Button,
  Card,
  Divider,
  Icon,
  ScreenHeader,
  SectionHeader,
  StatBlock,
  T,
  Tag,
} from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { AdminAPI, API_BASE_URL, apiError } from "../api/client";
import { colors, spacing } from "../theme";

export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const [stats, setStats] = useState(null);
  const [syncing, setSyncing] = useState(false);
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
    setSyncing(true);
    try {
      await AdminAPI.sync();
      Alert.alert("Synced", "Players and matches refreshed from the provider.");
      loadStats();
    } catch (e) {
      Alert.alert("Error", apiError(e));
    } finally {
      setSyncing(false);
    }
  }

  const METRICS = stats
    ? [
        { label: "Users", value: stats.total_users },
        { label: "Leagues", value: stats.total_leagues },
        { label: "Active", value: stats.active_leagues },
        { label: "Teams", value: stats.total_teams },
        { label: "Players", value: stats.total_players },
      ]
    : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Profile" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: 0 }}>
        {/* Identity */}
        <Card variant="elevated">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar name={user?.display_name || "Player"} size={60} />
            <View style={{ flex: 1 }}>
              <T.H2 numberOfLines={1}>{user?.display_name}</T.H2>
              <T.Muted numberOfLines={1}>{user?.email}</T.Muted>
              <View style={{ flexDirection: "row", marginTop: spacing.sm }}>
                <Tag label={isDev ? "Developer" : "Member"} color={isDev ? colors.primary : colors.textMuted} solid={isDev} icon={isDev ? "construct" : "person"} iconSet="ion" />
              </View>
            </View>
          </View>
        </Card>

        {/* Developer dashboard */}
        {isDev ? (
          <Card>
            <SectionHeader title="Developer Dashboard" />
            {stats ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: spacing.lg }}>
                {METRICS.map((m) => (
                  <View key={m.label} style={{ width: "33%" }}>
                    <StatBlock value={m.value} label={m.label} color={colors.primary} />
                  </View>
                ))}
              </View>
            ) : (
              <T.Muted>Loading metrics…</T.Muted>
            )}

            {stats?.most_drafted?.length ? (
              <View style={{ marginTop: spacing.lg }}>
                <T.Overline style={{ marginBottom: spacing.sm }}>Most drafted</T.Overline>
                {stats.most_drafted.slice(0, 5).map((p, i) => (
                  <View key={p.player_id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 5 }}>
                    <Text style={{ color: colors.textDim, fontWeight: "800", width: 18, fontVariant: ["tabular-nums"] }}>{i + 1}</Text>
                    <Text style={{ color: colors.text, flex: 1, fontWeight: "600" }} numberOfLines={1}>{p.name}</Text>
                    <Tag label={`${p.times_drafted}×`} color={colors.accent} />
                  </View>
                ))}
              </View>
            ) : null}

            <Button title="Sync Stats Provider" variant="secondary" icon="sync" onPress={sync} loading={syncing} style={{ marginTop: spacing.lg }} />
          </Card>
        ) : null}

        {/* Legal */}
        <Card padded={false}>
          <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
            <T.Overline>About & Legal</T.Overline>
          </View>
          <LinkRow icon="shield-checkmark-outline" label="Privacy Policy" onPress={() => Linking.openURL(`${API_BASE_URL}/privacy`)} />
          <Divider style={{ marginHorizontal: spacing.lg }} />
          <LinkRow icon="document-text-outline" label="Terms of Service" onPress={() => Linking.openURL(`${API_BASE_URL}/terms`)} />
        </Card>

        <Button title="Log Out" variant="danger" icon="log-out-outline" onPress={logout} style={{ marginTop: spacing.sm }} />
        <Text style={{ color: colors.textDim, textAlign: "center", marginTop: spacing.lg, fontSize: 12 }}>
          Fantasy Volleyball · v1.0.0
        </Text>
      </ScrollView>
    </View>
  );
}

function LinkRow({ icon, label, onPress }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      <Icon name={icon} size={20} color={colors.textMuted} />
      <Text style={{ color: colors.text, fontWeight: "600", flex: 1 }}>{label}</Text>
      <Icon name="chevron-forward" size={18} color={colors.textDim} />
    </Pressable>
  );
}
