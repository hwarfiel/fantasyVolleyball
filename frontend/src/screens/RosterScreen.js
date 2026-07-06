import React, { useCallback, useState } from "react";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Button, Card, Loading, PositionBadge, T } from "../components/ui";
import { RosterAPI, apiError } from "../api/client";
import { colors, spacing } from "../theme";

export default function RosterScreen({ route, navigation }) {
  const { leagueId } = route.params;
  const [roster, setRoster] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("roster"); // roster | freeagents
  const [freeAgents, setFreeAgents] = useState([]);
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
    try {
      const { data } = await RosterAPI.freeAgents(leagueId);
      setFreeAgents(data.slice(0, 100));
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

  async function drop(playerId) {
    Alert.alert("Drop player?", "They'll return to free agents.", [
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

  if (loading) return <Loading />;

  const totalPoints = roster.reduce((s, r) => s + (r.season_points || 0), 0);

  if (mode === "freeagents") {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <FlatList
          data={freeAgents}
          keyExtractor={(p) => String(p.id)}
          contentContainerStyle={{ padding: spacing.lg }}
          ListHeaderComponent={
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md }}>
              <T.H1>Free Agents</T.H1>
              <Button title="Done" variant="ghost" onPress={() => setMode("roster")} style={{ paddingVertical: 8 }} />
            </View>
          }
          renderItem={({ item }) => (
            <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.card, borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: "700" }}>{item.name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>{item.real_team}</Text>
              </View>
              <PositionBadge position={item.position} />
              <Pressable disabled={busy} onPress={() => add(item.id)} style={{ marginLeft: spacing.md }}>
                <Text style={{ color: colors.green, fontWeight: "800" }}>+ ADD</Text>
              </Pressable>
            </View>
          )}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={roster}
        keyExtractor={(r) => String(r.player.id)}
        contentContainerStyle={{ padding: spacing.lg }}
        ListHeaderComponent={
          <>
            <Card>
              <T.Muted>Season Total</T.Muted>
              <Text style={{ color: colors.primary, fontSize: 34, fontWeight: "900" }}>{totalPoints.toFixed(1)}</Text>
              <T.Muted>{roster.length} players rostered</T.Muted>
            </Card>
            <View style={{ flexDirection: "row", marginBottom: spacing.md }}>
              <Button title="+ Add Players" onPress={loadFreeAgents} style={{ flex: 1, marginRight: spacing.sm }} />
              <Button title="Set Lineup" variant="secondary" onPress={() => navigation.navigate("Lineup", { leagueId })} style={{ flex: 1 }} />
            </View>
          </>
        }
        ListEmptyComponent={<T.Muted>No players yet. Draft or add free agents.</T.Muted>}
        renderItem={({ item }) => (
          <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.card, borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "700" }}>{item.player.name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>{item.player.real_team}</Text>
            </View>
            <PositionBadge position={item.player.position} />
            <Text style={{ color: colors.text, fontWeight: "800", width: 60, textAlign: "right" }}>{(item.season_points || 0).toFixed(1)}</Text>
            <Pressable disabled={busy} onPress={() => drop(item.player.id)} style={{ marginLeft: spacing.md }}>
              <Text style={{ color: colors.red, fontWeight: "700" }}>✕</Text>
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}
