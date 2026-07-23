import React, { useCallback, useState } from "react";
import { Alert, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Avatar,
  Button,
  Callout,
  Card,
  Divider,
  Field,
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
import { confirmAction } from "../utils/confirm";
import { colors, spacing, proLeagueLabel } from "../theme";

const PRO_COLOR = { MLV: colors.primary, NCAAW: colors.violet, NCAAM: colors.accent };

export default function LeagueDetailScreen({ route, navigation }) {
  const { leagueId } = route.params;
  const { user } = useAuth();
  const [league, setLeague] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [joinName, setJoinName] = useState("");
  const [joinPass, setJoinPass] = useState("");
  const [editingName, setEditingName] = useState(false);
  const [rosterName, setRosterName] = useState("");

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
  const isDev = user?.role === "developer";
  const isCommissioner = league.admin_id === user?.id || isDev;
  const myTeam = league.teams.find((t) => t.owner_id === user?.id);
  const isMember = !!myTeam;
  // Co-commissioners share day-to-day management (schedule, settings) but only
  // the commissioner (or a developer) can reassign who runs the league.
  const isManager = isCommissioner || !!myTeam?.is_co_commissioner;
  const spotsLeft = league.max_teams - league.teams.length;
  const preSeason = league.status === "setup" || league.status === "drafting";

  async function join() {
    setBusy(true);
    try {
      const team_name = joinName.trim() || `${user.display_name}'s Team`;
      const passcode = league.is_public ? null : joinPass.trim() || null;
      await LeagueAPI.join(leagueId, { team_name, passcode });
      setJoinName("");
      setJoinPass("");
      await load();
    } catch (e) {
      Alert.alert("Could not join", apiError(e));
    } finally {
      setBusy(false);
    }
  }

  async function saveRosterName() {
    const name = rosterName.trim();
    if (!name) return;
    setBusy(true);
    try {
      await LeagueAPI.rename(leagueId, name);
      setEditingName(false);
      await load();
    } catch (e) {
      Alert.alert("Couldn't rename roster", apiError(e));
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

  function makeCommissioner(team) {
    const who = team.owner_name || team.name;
    confirmAction({
      title: `Make ${who} commissioner?`,
      message: "They'll take over running this league. The current commissioner becomes a regular member.",
      confirmLabel: "Transfer",
      destructive: false,
      onConfirm: async () => {
        setBusy(true);
        try {
          await LeagueAPI.transferCommissioner(leagueId, team.owner_id);
          await load();
        } catch (e) {
          Alert.alert("Couldn't transfer", apiError(e));
        } finally {
          setBusy(false);
        }
      },
    });
  }

  async function toggleCoCommissioner(team) {
    setBusy(true);
    try {
      if (team.is_co_commissioner) {
        await LeagueAPI.removeCoCommissioner(leagueId, team.owner_id);
      } else {
        await LeagueAPI.addCoCommissioner(leagueId, team.owner_id);
      }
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

      {/* Primary action — join, and name your roster on the way in */}
      {!isMember && league.status === "setup" ? (
        <Card>
          <SectionHeader title="Join this league" />
          <T.Muted style={{ marginBottom: spacing.md }}>
            Name your roster to join. You can rename it any time before the draft starts.
          </T.Muted>
          <Field
            label="Roster name"
            icon="shield-outline"
            value={joinName}
            onChangeText={setJoinName}
            maxLength={60}
            placeholder={`${user?.display_name || "My"}'s Team`}
          />
          {!league.is_public ? (
            <Field
              label="Passcode"
              icon="key-outline"
              value={joinPass}
              onChangeText={setJoinPass}
              placeholder="Enter league passcode"
            />
          ) : null}
          <Button title="Join This League" icon="enter-outline" onPress={join} loading={busy} size="lg" />
        </Card>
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

          {/* Roster name is editable only until the draft starts */}
          {league.status === "setup" ? (
            editingName ? (
              <Card style={{ marginTop: spacing.md }}>
                <SectionHeader title="Roster name" />
                <Field
                  label="Roster name"
                  icon="shield-outline"
                  value={rosterName}
                  onChangeText={setRosterName}
                  maxLength={60}
                  placeholder="Your roster name"
                />
                <Button title="Save Name" icon="checkmark" onPress={saveRosterName} loading={busy} disabled={!rosterName.trim()} />
                <Button title="Cancel" variant="ghost" onPress={() => setEditingName(false)} style={{ marginTop: spacing.xs }} />
              </Card>
            ) : (
              <>
                <View style={{ height: spacing.sm }} />
                <Button
                  title="Edit Roster Name"
                  variant="ghost"
                  icon="create-outline"
                  onPress={() => {
                    setRosterName(myTeam.name);
                    setEditingName(true);
                  }}
                />
              </>
            )
          ) : null}
        </>
      ) : null}

      {isManager ? (
        <Card style={{ marginTop: spacing.lg }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm }}>
            <Icon name="construct-outline" size={18} color={colors.primary} />
            <T.H2>Commissioner Tools</T.H2>
          </View>
          <T.Muted style={{ marginBottom: spacing.md }}>
            {isCommissioner
              ? "You run this league. Start the draft, then generate the weekly schedule."
              : "You're a co-commissioner. Help run the draft and generate the weekly schedule."}
          </T.Muted>
          <Button title="Generate Schedule" variant="secondary" icon="calendar-outline" onPress={makeSchedule} loading={busy} />

          {/* Only the commissioner (or a developer) can reassign who runs the league. */}
          {isCommissioner ? (
            <View style={{ marginTop: spacing.lg }}>
              <Divider style={{ marginBottom: spacing.lg }} />
              <T.Overline style={{ marginBottom: spacing.xs }}>Manage Commissioners</T.Overline>
              <T.Muted style={{ marginBottom: spacing.md }}>
                Add a co-commissioner to share management, or hand the league to another member.
              </T.Muted>
              {league.teams.filter((t) => t.owner_id !== league.admin_id).length === 0 ? (
                <T.Muted>Invite more members to assign co-commissioners.</T.Muted>
              ) : (
                league.teams
                  .filter((t) => t.owner_id !== league.admin_id)
                  .map((t, i) => (
                    <View key={t.id}>
                      {i > 0 ? <Divider style={{ marginVertical: spacing.sm }} /> : null}
                      <ManageMemberRow
                        team={t}
                        busy={busy}
                        onToggleCo={() => toggleCoCommissioner(t)}
                        onMakeCommissioner={() => makeCommissioner(t)}
                      />
                    </View>
                  ))
              )}
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* Teams */}
      <Card style={{ marginTop: spacing.lg }}>
        <SectionHeader title={`Teams · ${league.teams.length}`} />
        {league.teams.map((t, i) => {
          const you = t.owner_id === user?.id;
          const commish = t.owner_id === league.admin_id;
          return (
            <View key={t.id}>
              {i > 0 ? <Divider /> : null}
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md }}>
                <Avatar name={t.name} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: "700" }} numberOfLines={1}>{t.name}</Text>
                  {t.owner_name ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 1 }}>
                      <Icon name="person-outline" size={11} color={colors.textDim} />
                      <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "600" }} numberOfLines={1}>
                        {t.owner_name}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {commish ? <Tag label="Commissioner" color={colors.gold} icon="ribbon" /> : null}
                {!commish && t.is_co_commissioner ? <Tag label="Co-commish" color={colors.accent} icon="ribbon-outline" /> : null}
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

function ManageMemberRow({ team, busy, onToggleCo, onMakeCommissioner }) {
  const isCo = team.is_co_commissioner;
  return (
    <View style={{ paddingVertical: spacing.xs }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Avatar name={team.owner_name || team.name} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.text, fontWeight: "700" }} numberOfLines={1}>
            {team.owner_name || team.name}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: 12, fontWeight: "600" }} numberOfLines={1}>
            {team.name}
          </Text>
        </View>
        {isCo ? <Tag label="Co-commish" color={colors.accent} icon="ribbon-outline" /> : null}
      </View>
      <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm }}>
        <Button
          title={isCo ? "Remove co-commish" : "Make co-commish"}
          variant={isCo ? "ghost" : "secondary"}
          size="sm"
          icon={isCo ? "person-remove-outline" : "person-add-outline"}
          onPress={onToggleCo}
          disabled={busy}
          fullWidth={false}
          style={{ flex: 1 }}
        />
        <Button
          title="Make commissioner"
          variant="secondary"
          size="sm"
          icon="ribbon-outline"
          onPress={onMakeCommissioner}
          disabled={busy}
          fullWidth={false}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );
}

function cap(s = "") {
  return String(s).charAt(0).toUpperCase() + String(s).slice(1);
}
