import React, { useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { Button, Field, T } from "../components/ui";
import { LeagueAPI, apiError } from "../api/client";
import { colors, spacing, proLeagueLabel } from "../theme";

const PRO_LEAGUES = ["MLV", "NCAAW", "NCAAM"];
const SCORING = [
  ["points", "Points (per-stat scoring)"],
  ["categories", "Categories (5-cat head-to-head)"],
];

function Selector({ options, value, onChange }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      {options.map(([key, label]) => (
        <Pressable
          key={key}
          onPress={() => onChange(key)}
          style={{
            padding: spacing.md,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: value === key ? colors.primary : colors.border,
            backgroundColor: value === key ? colors.primary + "22" : colors.card,
            marginBottom: spacing.sm,
          }}
        >
          <Text style={{ color: colors.text, fontWeight: value === key ? "700" : "500" }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function CreateLeagueScreen({ navigation }) {
  const [name, setName] = useState("");
  const [teamName, setTeamName] = useState("");
  const [proLeague, setProLeague] = useState("MLV");
  const [scoringType, setScoringType] = useState("points");
  const [isPublic, setIsPublic] = useState(true);
  const [passcode, setPasscode] = useState("");
  const [maxTeams, setMaxTeams] = useState("8");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    setError("");
    setLoading(true);
    try {
      const { data } = await LeagueAPI.create({
        name: name.trim(),
        team_name: teamName.trim() || "My Team",
        pro_league: proLeague,
        scoring_type: scoringType,
        is_public: isPublic,
        passcode: isPublic ? null : passcode.trim() || null,
        max_teams: parseInt(maxTeams, 10) || 8,
      });
      navigation.replace("LeagueDetail", { leagueId: data.id, name: data.name });
    } catch (e) {
      setError(apiError(e, "Could not create league"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      <Field label="League Name" value={name} onChangeText={setName} placeholder="Spike Squad Showdown" />
      <Field label="Your Team Name" value={teamName} onChangeText={setTeamName} placeholder="My Team" />

      <T.H2 style={{ marginBottom: spacing.sm }}>Player Pool</T.H2>
      <Selector options={PRO_LEAGUES.map((l) => [l, proLeagueLabel[l]])} value={proLeague} onChange={setProLeague} />

      <T.H2 style={{ marginBottom: spacing.sm }}>Scoring</T.H2>
      <Selector options={SCORING} value={scoringType} onChange={setScoringType} />

      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md }}>
        <T.Body>Public league</T.Body>
        <Switch value={isPublic} onValueChange={setIsPublic} trackColor={{ true: colors.primary }} />
      </View>
      {!isPublic ? <Field label="Passcode" value={passcode} onChangeText={setPasscode} placeholder="Share this to let people join" /> : null}
      <Field label="Max Teams" value={maxTeams} onChangeText={setMaxTeams} keyboardType="number-pad" />

      {error ? <Text style={{ color: colors.red, marginBottom: spacing.md }}>{error}</Text> : null}
      <Button title="Create League" onPress={submit} loading={loading} disabled={!name.trim()} />
    </ScrollView>
  );
}
