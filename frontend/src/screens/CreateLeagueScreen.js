import React, { useState } from "react";
import { Pressable, ScrollView, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, Callout, Chip, Field, Icon, T } from "../components/ui";
import { LeagueAPI, apiError } from "../api/client";
import { colors, spacing, radius, proLeagueLabel } from "../theme";

const PRO_LEAGUES = [
  { key: "MLV", title: "Major League Volleyball", desc: "Top U.S. pro women's volleyball", color: colors.primary },
  { key: "NCAAW", title: "NCAA D-I Women", desc: "College women's Division I", color: colors.violet },
  { key: "NCAAM", title: "NCAA D-I Men", desc: "College men's Division I", color: colors.accent },
];
const SCORING = [
  { key: "points", title: "Points", desc: "Every stat scores — simple and beginner-friendly", badge: "Recommended" },
  { key: "categories", title: "Categories", desc: "Head-to-head across 5 stat categories" },
];
const TEAM_SIZES = ["4", "6", "8", "10", "12"];

function OptionCard({ title, desc, color = colors.primary, selected, onPress, badge }) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.md,
        borderRadius: radius.md,
        borderWidth: 1.5,
        borderColor: selected ? color : colors.border,
        backgroundColor: selected ? color + "1A" : colors.card,
        marginBottom: spacing.sm,
      }}
    >
      <View style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: color }} />
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15 }}>{title}</Text>
          {badge ? (
            <View style={{ backgroundColor: colors.greenSoft, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999 }}>
              <Text style={{ color: colors.green, fontSize: 10, fontWeight: "800", letterSpacing: 0.3 }}>{badge.toUpperCase()}</Text>
            </View>
          ) : null}
        </View>
        <Text style={{ color: colors.textMuted, fontSize: 12.5, marginTop: 2 }}>{desc}</Text>
      </View>
      <Icon
        name={selected ? "checkmark-circle" : "ellipse-outline"}
        size={22}
        color={selected ? color : colors.textDim}
      />
    </Pressable>
  );
}

export default function CreateLeagueScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");
  const [teamName, setTeamName] = useState("");
  const [proLeague, setProLeague] = useState("MLV");
  const [scoringType, setScoringType] = useState("points"); // default-bias toward Points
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
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}>
        <T.Overline style={{ marginBottom: spacing.xs }}>The basics</T.Overline>
        <Field label="League Name" icon="trophy-outline" value={name} onChangeText={setName} placeholder="Spike Squad Showdown" />
        <Field label="Your Team Name" icon="shield-outline" value={teamName} onChangeText={setTeamName} placeholder="My Team" />

        <T.Overline style={{ marginTop: spacing.sm, marginBottom: spacing.sm }}>Player pool</T.Overline>
        {PRO_LEAGUES.map((o) => (
          <OptionCard key={o.key} {...o} selected={proLeague === o.key} onPress={() => setProLeague(o.key)} />
        ))}

        <T.Overline style={{ marginTop: spacing.sm, marginBottom: spacing.sm }}>Scoring</T.Overline>
        {SCORING.map((o) => (
          <OptionCard
            key={o.key}
            {...o}
            color={colors.primary}
            selected={scoringType === o.key}
            onPress={() => setScoringType(o.key)}
          />
        ))}

        <T.Overline style={{ marginTop: spacing.sm, marginBottom: spacing.sm }}>League size</T.Overline>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.lg }}>
          {TEAM_SIZES.map((n) => (
            <Chip key={n} label={`${n} teams`} active={maxTeams === n} onPress={() => setMaxTeams(n)} />
          ))}
        </View>

        <T.Overline style={{ marginBottom: spacing.sm }}>Privacy</T.Overline>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radius.md,
            padding: spacing.md,
            marginBottom: spacing.sm,
          }}
        >
          <View style={{ flex: 1, marginRight: spacing.md }}>
            <T.Strong>Public league</T.Strong>
            <T.Muted>{isPublic ? "Anyone can find and join it" : "Only people with the passcode can join"}</T.Muted>
          </View>
          <Switch value={isPublic} onValueChange={setIsPublic} trackColor={{ true: colors.primary, false: colors.cardHi }} thumbColor="#fff" />
        </View>
        {/* Progressive disclosure — only ask for a passcode when it's needed */}
        {!isPublic ? (
          <Field label="Passcode" icon="key-outline" value={passcode} onChangeText={setPasscode} placeholder="Share this to let people in" />
        ) : null}

        {error ? <Callout tone="danger" style={{ marginTop: spacing.md }}>{error}</Callout> : null}
      </ScrollView>

      {/* Sticky, thumb-reachable primary action (Fitts's Law) */}
      <View
        style={{
          padding: spacing.lg,
          paddingBottom: spacing.md + insets.bottom,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          backgroundColor: colors.nav,
        }}
      >
        <Button title="Create League" icon="rocket-outline" onPress={submit} loading={loading} disabled={!name.trim()} size="lg" />
      </View>
    </View>
  );
}
