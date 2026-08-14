import React, { useCallback, useState } from "react";
import { Alert, FlatList, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Avatar,
  Button,
  Callout,
  Card,
  Chip,
  Divider,
  Icon,
  Loading,
  PositionBadge,
  ProgressBar,
  SearchBar,
  SectionHeader,
  T,
  Tag,
} from "../components/ui";
import { RosterAPI, apiError } from "../api/client";
import { playerMatches } from "../utils/search";
import { colors, spacing, radius, positionLabel } from "../theme";

// Mirrors models.ALL_SLOTS: 1 S / 3 PIN / 2 MB / 1 L / 3 flex starters + 5 bench.
const ROSTER_MAX = 15;
const STARTER_COUNT = 10;
const STARTER_NEED = { PIN: 3, MB: 2, S: 1, L: 1 }; // position-locked slots; flex takes anyone
const GROUP_ORDER = ["PIN", "MB", "S", "L"];
const FA_FILTERS = [["ALL", "All"], ["PIN", "Pins"], ["MB", "Middles"], ["S", "Setters"], ["L", "Liberos"]];

export default function RosterScreen({ route, navigation }) {
  const { leagueId } = route.params;
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("roster"); // roster | freeagents
  const [freeAgents, setFreeAgents] = useState([]);
  const [faFilter, setFaFilter] = useState("ALL");
  const [faQuery, setFaQuery] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await RosterAPI.get(leagueId);
      setRoster(data);
    } catch (e) {
      Alert.alert("Error", apiError(e));
    } finally {
      setLoading(false);
    }
  }, [leagueId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  async function loadFreeAgents() {
    setMode("freeagents");
    setFaQuery("");
    try {
      // Full pool, so search reaches every player; the list itself is capped
      // at render time.
      const { data } = await RosterAPI.freeAgents(leagueId);
      setFreeAgents(data);
    } catch (e) { Alert.alert("Error", apiError(e)); }
  }

  async function add(playerId) {
    setBusy(true);
    try {
      await RosterAPI.addDrop(leagueId, { add_player_id: playerId });
      await load();
      setMode("roster");
    } catch (e) { Alert.alert("Can't add", apiError(e)); }
    finally { setBusy(false); }
  }

  function drop(playerId, name) {
    Alert.alert("Drop player?", `${name} will return to free agents.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Drop",
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          try { await RosterAPI.addDrop(leagueId, { drop_player_id: playerId }); await load(); }
          catch (e) { Alert.alert("Error", apiError(e)); }
          finally { setBusy(false); }
        },
      },
    ]);
  }

  if (loading) return <Loading label="Loading roster…" />;

  const totalPoints = roster.reduce((s, r) => s + (r.season_points || 0), 0);

  // --- Free agents ---
  if (mode === "freeagents") {
    const matches = freeAgents.filter(
      (p) => (faFilter === "ALL" || p.position === faFilter) && playerMatches(p, faQuery)
    );
    const list = matches.slice(0, 100);
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <FlatList
          data={list}
          keyExtractor={(p) => String(p.id)}
          contentContainerStyle={{ padding: spacing.lg }}
          ListHeaderComponent={
            <>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md }}>
                <T.H1>Add Players</T.H1>
                <Button title="Done" variant="ghost" size="sm" fullWidth={false} onPress={() => setMode("roster")} />
              </View>
              <SearchBar
                value={faQuery}
                onChangeText={setFaQuery}
                placeholder="Search by player or school"
                style={{ marginBottom: spacing.md }}
              />
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.md }}>
                {FA_FILTERS.map(([key, label]) => (
                  <Chip key={key} label={label} active={faFilter === key} onPress={() => setFaFilter(key)} color={key === "ALL" ? colors.primary : colors[key]} />
                ))}
              </View>
            </>
          }
          ListFooterComponent={
            matches.length > list.length ? (
              <T.Muted style={{ textAlign: "center", marginTop: spacing.sm }}>
                Showing {list.length} of {matches.length} — search to narrow it down.
              </T.Muted>
            ) : null
          }
          ListEmptyComponent={
            <T.Muted>{faQuery ? `No free agents match “${faQuery}”.` : "No free agents match this filter."}</T.Muted>
          }
          renderItem={({ item }) => (
            <PlayerRow
              player={item}
              right={
                <Pressable disabled={busy} onPress={() => add(item.id)} hitSlop={8} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon name="add-circle" size={22} color={colors.green} />
                  <Text style={{ color: colors.green, fontWeight: "800", fontSize: 13 }}>Add</Text>
                </Pressable>
              }
            />
          )}
        />
      </View>
    );
  }

  // --- Roster ---
  const counts = roster.reduce((m, r) => { m[r.player.position] = (m[r.player.position] || 0) + 1; return m; }, {});
  const missing = GROUP_ORDER
    .map((pos) => ({ pos, short: (STARTER_NEED[pos] || 0) - (counts[pos] || 0) }))
    .filter((x) => x.short > 0);
  // Beyond the position-locked slots, the three flex spots just need bodies.
  const flexShort = Math.max(0, STARTER_COUNT - roster.length - missing.reduce((s, m) => s + m.short, 0));
  const canStart = missing.length === 0 && flexShort === 0;
  const grouped = GROUP_ORDER
    .map((pos) => ({ pos, items: roster.filter((r) => r.player.position === pos) }))
    .filter((g) => g.items.length > 0);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      {/* Hero: numbers are the star */}
      <Card variant="elevated">
        <T.Overline>Season Total</T.Overline>
        <Text style={{ color: colors.primary, fontSize: 44, fontWeight: "900", letterSpacing: -1, fontVariant: ["tabular-nums"], marginVertical: 2 }}>
          {totalPoints.toFixed(1)}
        </Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginTop: spacing.xs }}>
          <T.Muted>{roster.length} of {ROSTER_MAX} roster spots filled</T.Muted>
        </View>
        <ProgressBar value={roster.length} max={ROSTER_MAX} style={{ marginTop: spacing.sm }} />
      </Card>

      {/* Loss-aversion nudge — you literally can't score without a full lineup */}
      {!canStart ? (
        <Callout
          tone="warn"
          title="You can't field a full starting lineup"
          action={<Button title="Add Players" icon="add" size="sm" onPress={loadFreeAgents} />}
        >
          {`Still need ${[
            ...missing.map((m) => `${m.short} ${positionLabel[m.pos].toLowerCase()}${m.short > 1 ? "s" : ""}`),
            ...(flexShort ? [`${flexShort} more for flex`] : []),
          ].join(", ")}. Empty starter slots score zero.`}
        </Callout>
      ) : null}

      {/* Actions — hero flips to whatever unblocks the user */}
      <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.lg }}>
        {canStart ? (
          <>
            <Button title="Set Lineup" icon="clipboard-outline" onPress={() => navigation.navigate("Lineup", { leagueId })} style={{ flex: 1 }} />
            <Button title="Add" icon="add" variant="secondary" onPress={loadFreeAgents} style={{ flex: 1 }} />
          </>
        ) : (
          <>
            <Button title="Add Players" icon="add" onPress={loadFreeAgents} style={{ flex: 1 }} />
            <Button title="Lineup" icon="clipboard-outline" variant="secondary" onPress={() => navigation.navigate("Lineup", { leagueId })} style={{ flex: 1 }} />
          </>
        )}
      </View>

      {roster.length === 0 ? (
        <Card style={{ alignItems: "center", paddingVertical: spacing.xl }}>
          <Icon name="people-outline" size={30} color={colors.textDim} />
          <T.Muted style={{ marginTop: spacing.sm, textAlign: "center" }}>No players yet. Draft or add free agents to build your squad.</T.Muted>
        </Card>
      ) : (
        grouped.map((g) => (
          <View key={g.pos} style={{ marginBottom: spacing.md }}>
            <SectionHeader title={`${positionLabel[g.pos]}s · ${g.items.length}`} />
            {g.items.map((item) => (
              <PlayerRow
                key={item.player.id}
                player={item.player}
                points={item.season_points}
                right={
                  <Pressable disabled={busy} onPress={() => drop(item.player.id, item.player.name)} hitSlop={8} style={{ paddingLeft: spacing.sm }}>
                    <Icon name="close-circle-outline" size={22} color={colors.textDim} />
                  </Pressable>
                }
              />
            ))}
          </View>
        ))
      )}
      <View style={{ height: spacing.xl }} />
    </ScrollView>
  );
}

function PlayerRow({ player, points, right }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        backgroundColor: colors.card,
        borderRadius: radius.md,
        padding: spacing.md,
        marginBottom: spacing.sm,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      <Avatar name={player.name} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }} numberOfLines={1}>{player.name}</Text>
        <Text style={{ color: colors.textMuted, fontSize: 12 }}>{player.real_team}</Text>
      </View>
      <PositionBadge position={player.position} />
      {points != null ? (
        <Text style={{ color: colors.text, fontWeight: "800", fontSize: 15, width: 52, textAlign: "right", fontVariant: ["tabular-nums"] }}>
          {(points || 0).toFixed(1)}
        </Text>
      ) : null}
      {right}
    </View>
  );
}
