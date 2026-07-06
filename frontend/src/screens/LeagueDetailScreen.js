import React, { useCallback, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Button, Card, Loading, T } from "../components/ui";
import { LeagueAPI, apiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors, spacing, proLeagueLabel } from "../theme";

export default function LeagueDetailScreen({ route, navigation }) {
  const { leagueId } = route.params;
  const { user } = useAuth();
  const [league, setLeague] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await LeagueAPI.get(leagueId);
      setLeague(data);
      navigation.setOptions({ title: data.name });
    } catch (e) {
      Alert.alert("Error", apiError(e));
    } finally {
      setLoading(false);
    }
  }, [leagueId, navigation]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (loading || !league) return <Loading />;

  const isAdmin = league.admin_id === user?.id || user?.role === "developer";
  const myTeam = league.teams.find((t) => t.owner_id === user?.id);
  const isMember = !!myTeam;

  async function join() {
    let passcode = null;
    if (!league.is_public) {
      // Simple prompt fallback: ask on a separate screen would be nicer.
      passcode = await new Promise((resolve) => {
        Alert.prompt
          ? Alert.prompt("Passcode", "Enter league passcode", resolve)
          : resolve(null);
      });
    }
    setBusy(true);
    try {
      await LeagueAPI.join(leagueId, { team_name: `${user.display_name}'s Team`, passcode });
      await load();
    } catch (e) {
      Alert.alert("Could not join", apiError(e));
    } finally {
      setBusy(false);
    }
  }

  async function makeSchedule() {
    setBusy(true);
    try {
      await LeagueAPI.generateSchedule(leagueId);
      Alert.alert("Done", "Schedule generated.");
      await load();
    } catch (e) {
      Alert.alert("Error", apiError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      <Card>
        <T.H1>{league.name}</T.H1>
        <T.Muted style={{ marginTop: 4 }}>
          {proLeagueLabel[league.pro_league]} · {league.scoring_type} scoring · {league.is_public ? "Public" : "Private"}
        </T.Muted>
        <View style={{ flexDirection: "row", marginTop: spacing.md, flexWrap: "wrap" }}>
          <Stat label="Teams" value={`${league.teams.length}/${league.max_teams}`} />
          <Stat label="Status" value={league.status} />
          <Stat label="Season" value={league.season_year} />
        </View>
      </Card>

      {!isMember && league.status === "setup" ? (
        <Button title="Join League" onPress={join} loading={busy} />
      ) : null}

      {isMember ? (
        <>
          <Button title="🏐 My Roster & Lineup" onPress={() => navigation.navigate("Roster", { leagueId, teamId: myTeam.id })} />
          <View style={{ height: spacing.sm }} />
          <Button
            title={league.draft_started ? "▶ Draft Room (Live)" : "▶ Draft Room"}
            variant="secondary"
            onPress={() => navigation.navigate("Draft", { leagueId })}
          />
          <View style={{ height: spacing.sm }} />
          <Button title="📊 Standings" variant="ghost" onPress={() => navigation.navigate("Standings", { leagueId })} />
        </>
      ) : null}

      {isAdmin ? (
        <Card style={{ marginTop: spacing.lg }}>
          <T.H2 style={{ marginBottom: spacing.sm }}>Admin</T.H2>
          <T.Muted style={{ marginBottom: spacing.md }}>
            You run this league. Set the draft, then generate the weekly schedule.
          </T.Muted>
          <Button title="Generate Schedule" variant="secondary" onPress={makeSchedule} loading={busy} />
        </Card>
      ) : null}

      <Card style={{ marginTop: spacing.lg }}>
        <T.H2 style={{ marginBottom: spacing.sm }}>Teams</T.H2>
        {league.teams.map((t) => (
          <View key={t.id} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Text style={{ color: colors.text, fontWeight: "600" }}>{t.name}</Text>
            {t.owner_id === user?.id ? <Text style={{ color: colors.primary, fontSize: 12, fontWeight: "700" }}>YOU</Text> : null}
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

function Stat({ label, value }) {
  return (
    <View style={{ marginRight: spacing.xl }}>
      <Text style={{ color: colors.textMuted, fontSize: 12 }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: 16, fontWeight: "700" }}>{value}</Text>
    </View>
  );
}
