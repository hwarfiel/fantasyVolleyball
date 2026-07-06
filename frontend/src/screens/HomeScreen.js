import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View, Pressable } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Card, Loading, StatusPill, T } from "../components/ui";
import { MatchAPI, apiError } from "../api/client";
import { colors, spacing, proLeagueLabel } from "../theme";

const LEAGUES = ["MLV", "NCAAW", "NCAAM"];

function MatchRow({ m }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: spacing.sm }}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: "600" }}>{m.home_team}</Text>
        <Text style={{ color: colors.text, fontWeight: "600" }}>{m.away_team}</Text>
      </View>
      <View style={{ alignItems: "center", width: 44 }}>
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>{m.home_sets}</Text>
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 16 }}>{m.away_sets}</Text>
      </View>
      <View style={{ width: 74, alignItems: "flex-end" }}>
        <StatusPill status={m.status} />
      </View>
    </View>
  );
}

function Section({ title, matches, emptyText }) {
  return (
    <Card>
      <T.H2 style={{ marginBottom: spacing.sm }}>{title}</T.H2>
      {matches.length === 0 ? (
        <T.Muted>{emptyText}</T.Muted>
      ) : (
        matches.map((m, i) => (
          <View key={m.id}>
            {i > 0 ? <View style={{ height: 1, backgroundColor: colors.border }} /> : null}
            <MatchRow m={m} />
          </View>
        ))
      )}
    </Card>
  );
}

export default function HomeScreen() {
  const [league, setLeague] = useState("MLV");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (lg) => {
    try {
      setError("");
      const { data } = await MatchAPI.dashboard(lg);
      setData(data);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load(league);
    }, [league, load])
  );

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: spacing.lg }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(league); }} tintColor={colors.primary} />}
    >
      <T.H1 style={{ marginBottom: spacing.md }}>Scores</T.H1>
      <View style={{ flexDirection: "row", marginBottom: spacing.lg, flexWrap: "wrap" }}>
        {LEAGUES.map((lg) => (
          <Pressable
            key={lg}
            onPress={() => setLeague(lg)}
            style={{
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm,
              borderRadius: 999,
              marginRight: spacing.sm,
              marginBottom: spacing.sm,
              backgroundColor: league === lg ? colors.primary : colors.card,
              borderWidth: 1,
              borderColor: league === lg ? colors.primary : colors.border,
            }}
          >
            <Text style={{ color: league === lg ? "#fff" : colors.textMuted, fontWeight: "700", fontSize: 12 }}>
              {proLeagueLabel[lg]}
            </Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <Loading />
      ) : error ? (
        <Card><Text style={{ color: colors.red }}>{error}</Text></Card>
      ) : (
        <>
          <Section title="🔴 Live" matches={data.live} emptyText="No live matches right now." />
          <Section title="Upcoming" matches={data.upcoming} emptyText="No upcoming matches." />
          <Section title="Final" matches={data.finished} emptyText="No finished matches yet." />
        </>
      )}
    </ScrollView>
  );
}
