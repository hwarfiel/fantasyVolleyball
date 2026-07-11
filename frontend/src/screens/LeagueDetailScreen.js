import React, { useCallback, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Avatar,
  Button,
  Callout,
  Card,
  Divider,
  Icon,
  Loading,
  ProgressBar,
  SectionHeader,
  StatBlock,
  T,
  Tag,
} from "../components/ui";
import { LeagueAPI, apiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors, spacing, proLeagueLabel } from "../theme";

const PRO_COLOR = { MLV: colors.primary, NCAAW: colors.violet, NCAAM: colors.accent };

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

  if (loading || !league) return <Loading label="Loading league…" />;

  const accent = PRO_COLOR[league.pro_league] || colors.primary;
  const isAdmin = league.admin_id === user?.id || user?.role === "developer";
  const myTeam = league.teams.find((t) => t.owner_id === user?.id);
  const isMember = !!myTeam;
  const spotsLeft = league.max_teams - league.teams.length;
  const preSeason = league.status === "setup" || league.status === "drafting";

  async function join() {
    let passcode = null;
    if (!league.is_public) {
      passcode = await new Promise((resolve) => {
        Alert.prompt ? Alert.prompt("Passcode", "Enter league passcode", resolve) : resolve(null);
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
      {/* Hero */}
      <Card variant="elevated" style={{ overflow: "hidden" }}>
        <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, backgroundColor: accent }} />
        <View style={{ paddingLeft: spacing.sm }}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
            <T.H1 style={{ flex: 1 }}>{league.name}</T.H1>
            <Tag label={league.is_public ? "Public" : "Private"} color={league.is_public ? colors.accent : colors.textMuted} />
          </View>
          <T.Muted style={{ marginTop: 4 }}>
            {proLeagueLabel[league.pro_league]} · {league.scoring_type === "categories" ? "5-category" : "Points"} scoring
          </T.Muted>

          <View style={{ flexDirection: "row", marginTop: spacing.lg, gap: spacing.xxl }}>
            <StatBlock value={`${league.teams.length}/${league.max_teams}`} label="Teams" color={accent} />
            <StatBlock value={cap(league.status)} label="Status" />
            <StatBlock value={league.season_year} label="Season" />
          </View>

          <View style={{ marginTop: spacing.lg }}>
            <ProgressBar value={league.teams.length} max={league.max_teams} color={accent} />
          </View>
        </View>
      </Card>

      {/* Scarcity nudge to fill the league */}
      {preSeason && spotsLeft > 0 ? (
        <Callout tone="info" icon="people" title={`${spotsLeft} spot${spotsLeft === 1 ? "" : "s"} left`}>
          Invite friends before the draft — leagues are more fun full.
        </Callout>
      ) : null}

      {/* Primary action — exactly one hero, chosen by context */}
      {!isMember && league.status === "setup" ? (
        <Button title="Join This League" icon="enter-outline" onPress={join} loading={busy} size="lg" />
      ) : null}

      {isMember ? (
        <>
          {preSeason ? (
            <>
              <Button
                title={league.draft_started ? "Enter Draft Room · Live" : "Enter Draft Room"}
                icon="flash"
                onPress={() => navigation.navigate("Draft", { leagueId })}
                size="lg"
              />
              <View style={{ height: spacing.sm }} />
              <Button title="My Roster & Lineup" variant="secondary" icon="clipboard-outline" onPress={() => navigation.navigate("Roster", { leagueId, teamId: myTeam.id })} />
            </>
          ) : (
            <>
              <Button title="My Roster & Lineup" icon="clipboard-outline" onPress={() => navigation.navigate("Roster", { leagueId, teamId: myTeam.id })} size="lg" />
              <View style={{ height: spacing.sm }} />
              <Button title="Draft Results" variant="secondary" icon="flash-outline" onPress={() => navigation.navigate("Draft", { leagueId })} />
            </>
          )}
          <View style={{ height: spacing.sm }} />
          <Button title="Standings" variant="ghost" icon="podium-outline" onPress={() => navigation.navigate("Standings", { leagueId })} />
        </>
      ) : null}

      {isAdmin ? (
        <Card style={{ marginTop: spacing.lg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm }}>
            <Icon name="construct-outline" size={18} color={colors.primary} />
            <T.H2>Admin</T.H2>
          </View>
          <T.Muted style={{ marginBottom: spacing.md }}>
            You run this league. Start the draft, then generate the weekly schedule.
          </T.Muted>
          <Button title="Generate Schedule" variant="secondary" icon="calendar-outline" onPress={makeSchedule} loading={busy} />
        </Card>
      ) : null}

      {/* Teams */}
      <Card style={{ marginTop: spacing.lg }}>
        <SectionHeader title={`Teams · ${league.teams.length}`} />
        {league.teams.map((t, i) => {
          const you = t.owner_id === user?.id;
          const admin = t.owner_id === league.admin_id;
          return (
            <View key={t.id}>
              {i > 0 ? <Divider /> : null}
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md }}>
                <Avatar name={t.name} size={38} />
                <Text style={{ color: colors.text, fontWeight: "700", flex: 1 }} numberOfLines={1}>{t.name}</Text>
                {admin ? <Tag label="Admin" color={colors.gold} /> : null}
                {you ? <Tag label="You" color={colors.primary} solid /> : null}
              </View>
            </View>
          );
        })}
        {league.teams.length === 0 ? <T.Muted style={{ paddingVertical: spacing.sm }}>No teams yet.</T.Muted> : null}
      </Card>
    </ScrollView>
  );
}

function cap(s = "") {
  return String(s).charAt(0).toUpperCase() + String(s).slice(1);
}
