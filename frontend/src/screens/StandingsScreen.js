import React, { useCallback, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Card, Loading, T } from "../components/ui";
import { LeagueAPI, apiError } from "../api/client";
import { colors, spacing } from "../theme";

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

  if (loading) return <Loading />;

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      <T.H1 style={{ marginBottom: spacing.md }}>Standings</T.H1>
      {error ? <Text style={{ color: colors.red }}>{error}</Text> : null}
      <Card>
        <View style={{ flexDirection: "row", paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text style={{ color: colors.textMuted, width: 28, fontWeight: "700" }}>#</Text>
          <Text style={{ color: colors.textMuted, flex: 1, fontWeight: "700" }}>Team</Text>
          <Text style={{ color: colors.textMuted, width: 60, textAlign: "center", fontWeight: "700" }}>W-L</Text>
          <Text style={{ color: colors.textMuted, width: 70, textAlign: "right", fontWeight: "700" }}>PF</Text>
        </View>
        {rows.map((r, i) => (
          <View key={r.team_id} style={{ flexDirection: "row", alignItems: "center", paddingVertical: spacing.md, borderBottomWidth: i < rows.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
            <Text style={{ color: i < 4 ? colors.primary : colors.text, width: 28, fontWeight: "800" }}>{i + 1}</Text>
            <Text style={{ color: colors.text, flex: 1, fontWeight: "600" }}>{r.team_name}</Text>
            <Text style={{ color: colors.text, width: 60, textAlign: "center" }}>{r.wins}-{r.losses}</Text>
            <Text style={{ color: colors.text, width: 70, textAlign: "right", fontWeight: "700" }}>{r.points_for.toFixed(1)}</Text>
          </View>
        ))}
        {rows.length === 0 ? <T.Muted>No standings yet — generate a schedule and play some weeks.</T.Muted> : null}
      </Card>
      <T.Muted style={{ marginTop: spacing.sm }}>Top 4 seeds (highlighted) make the playoffs.</T.Muted>
    </ScrollView>
  );
}
