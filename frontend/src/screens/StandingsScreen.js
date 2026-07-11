import React, { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Avatar, Callout, Card, EmptyState, Icon, Loading, T } from "../components/ui";
import { LeagueAPI, apiError } from "../api/client";
import { colors, spacing } from "../theme";

const PLAYOFF_SPOTS = 4;
const MEDAL = { 0: "#F7C948", 1: "#C7CEDB", 2: "#CD8B5E" };

function Rank({ i }) {
  const inPlayoffs = i < PLAYOFF_SPOTS;
  if (i < 3) {
    return (
      <View style={{ width: 30, alignItems: "center" }}>
        <Icon set="mc" name="medal" size={20} color={MEDAL[i]} />
      </View>
    );
  }
  return (
    <View style={{ width: 30, alignItems: "center" }}>
      <Text style={{ color: inPlayoffs ? colors.primary : colors.textMuted, fontWeight: "800", fontSize: 15, fontVariant: ["tabular-nums"] }}>
        {i + 1}
      </Text>
    </View>
  );
}

export default function StandingsScreen({ route }) {
  const { leagueId } = route.params;
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const { data } = await LeagueAPI.standings(leagueId);
      setRows(data);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setLoading(false);
    }
  }, [leagueId]);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  if (loading) return <Loading label="Loading standings…" />;

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      <T.H1 style={{ marginBottom: spacing.md }}>Standings</T.H1>
      {error ? <Callout tone="danger">{error}</Callout> : null}

      {rows.length === 0 ? (
        <EmptyState
          icon="podium-outline"
          title="No standings yet"
          subtitle="Generate a schedule and play a few weeks — results show up here."
        />
      ) : (
        <>
          <Card padded={false} style={{ paddingVertical: spacing.xs }}>
            {/* Header row */}
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }}>
              <View style={{ width: 30, alignItems: "center" }}>
                <Text style={styles.head}>#</Text>
              </View>
              <Text style={[styles.head, { flex: 1, marginLeft: spacing.md }]}>Team</Text>
              <Text style={[styles.head, { width: 60, textAlign: "center" }]}>W-L</Text>
              <Text style={[styles.head, { width: 64, textAlign: "right" }]}>PF</Text>
            </View>

            {rows.map((r, i) => {
              const inPlayoffs = i < PLAYOFF_SPOTS;
              const showLine = i === PLAYOFF_SPOTS && rows.length > PLAYOFF_SPOTS;
              return (
                <View key={r.team_id}>
                  {/* Playoff cutoff — a clear "in vs out" frame */}
                  {showLine ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: 6 }}>
                      <View style={{ flex: 1, height: 1, backgroundColor: colors.primary + "55" }} />
                      <Text style={{ color: colors.primary, fontSize: 10, fontWeight: "800", letterSpacing: 1 }}>PLAYOFF LINE</Text>
                      <View style={{ flex: 1, height: 1, backgroundColor: colors.primary + "55" }} />
                    </View>
                  ) : null}
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      paddingHorizontal: spacing.lg,
                      paddingVertical: spacing.md,
                      backgroundColor: inPlayoffs ? colors.primary + "0D" : "transparent",
                    }}
                  >
                    <Rank i={i} />
                    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.sm, marginLeft: spacing.md }}>
                      <Avatar name={r.team_name} size={32} />
                      <Text style={{ color: colors.text, fontWeight: inPlayoffs ? "800" : "600", flex: 1 }} numberOfLines={1}>
                        {r.team_name}
                      </Text>
                    </View>
                    <Text style={{ color: colors.text, width: 60, textAlign: "center", fontWeight: "600", fontVariant: ["tabular-nums"] }}>
                      {r.wins}-{r.losses}
                    </Text>
                    <Text style={{ color: colors.text, width: 64, textAlign: "right", fontWeight: "800", fontVariant: ["tabular-nums"] }}>
                      {r.points_for.toFixed(1)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.sm, paddingHorizontal: spacing.xs }}>
            <Icon name="trophy" size={13} color={colors.primary} />
            <T.Muted>Top {PLAYOFF_SPOTS} seeds make the playoffs.</T.Muted>
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = {
  head: { color: colors.textMuted, fontWeight: "800", fontSize: 11, letterSpacing: 0.5 },
};
