import React, { useCallback, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Button, Card, Loading, PositionBadge, T } from "../components/ui";
import { RosterAPI, apiError } from "../api/client";
import { colors, spacing } from "../theme";

const STARTER_SLOTS = ["PIN1", "PIN2", "PIN3", "PIN4", "MB1", "MB2", "S1", "S2", "LIB"];
const SLOT_POSITION = { PIN1: "PIN", PIN2: "PIN", PIN3: "PIN", PIN4: "PIN", MB1: "MB", MB2: "MB", S1: "S", S2: "S", LIB: "L" };

// Which fantasy week is "current" — mirrors the seed anchor (season starts ~5
// weeks ago). Users can nudge the week to plan ahead.
const DEFAULT_WEEK = 6;

export default function LineupScreen({ route }) {
  const { leagueId } = route.params;
  const [week, setWeek] = useState(DEFAULT_WEEK);
  const [roster, setRoster] = useState([]);
  const [lineup, setLineup] = useState([]);
  const [assign, setAssign] = useState({}); // slot -> player_id
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, l] = await Promise.all([RosterAPI.get(leagueId), RosterAPI.lineup(leagueId, week)]);
      setRoster(r.data);
      setLineup(l.data);
      const a = {};
      l.data.forEach((s) => { if (s.player_id) a[s.slot] = s.player_id; });
      setAssign(a);
    } catch (e) {
      Alert.alert("Error", apiError(e));
    } finally {
      setLoading(false);
    }
  }, [leagueId, week]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const lockedSlots = useMemo(() => {
    const m = {};
    lineup.forEach((s) => { m[s.slot] = s.locked; });
    return m;
  }, [lineup]);

  const playersById = useMemo(() => {
    const m = {};
    roster.forEach((r) => { m[r.player.id] = r.player; });
    return m;
  }, [roster]);

  const usedIds = useMemo(() => new Set(Object.values(assign)), [assign]);

  function eligibleFor(slot) {
    const pos = SLOT_POSITION[slot];
    return roster
      .map((r) => r.player)
      .filter((p) => p.position === pos && (!usedIds.has(p.id) || assign[slot] === p.id));
  }

  function setSlot(slot, playerId) {
    if (lockedSlots[slot]) return;
    setAssign((prev) => {
      const next = { ...prev };
      if (next[slot] === playerId) delete next[slot];
      else next[slot] = playerId;
      return next;
    });
  }

  async function save() {
    setBusy(true);
    try {
      await RosterAPI.setLineup(leagueId, { week, assignments: assign });
      Alert.alert("Saved", `Week ${week} lineup locked in.`);
      await load();
    } catch (e) {
      Alert.alert("Can't save", apiError(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading />;

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: spacing.lg }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md }}>
        <T.H1>Lineup</T.H1>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable onPress={() => setWeek((w) => Math.max(1, w - 1))} style={{ padding: spacing.sm }}>
            <Text style={{ color: colors.primary, fontSize: 20, fontWeight: "800" }}>‹</Text>
          </Pressable>
          <Text style={{ color: colors.text, fontWeight: "700" }}>Week {week}</Text>
          <Pressable onPress={() => setWeek((w) => Math.min(10, w + 1))} style={{ padding: spacing.sm }}>
            <Text style={{ color: colors.primary, fontSize: 20, fontWeight: "800" }}>›</Text>
          </Pressable>
        </View>
      </View>
      <T.Muted style={{ marginBottom: spacing.md }}>
        Only starters score. A slot locks once that player's real match begins.
      </T.Muted>

      {STARTER_SLOTS.map((slot) => {
        const eligible = eligibleFor(slot);
        const currentId = assign[slot];
        const current = currentId ? playersById[currentId] : null;
        const locked = lockedSlots[slot];
        return (
          <Card key={slot} style={{ opacity: locked ? 0.7 : 1 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={{ color: colors.text, fontWeight: "800", marginRight: spacing.sm }}>{slot}</Text>
                <PositionBadge position={SLOT_POSITION[slot]} />
              </View>
              {locked ? <Text style={{ color: colors.yellow, fontSize: 11, fontWeight: "700" }}>🔒 LOCKED</Text> : null}
            </View>
            {current ? (
              <Text style={{ color: colors.text, marginBottom: spacing.sm }}>▶ {current.name} · {current.real_team}</Text>
            ) : (
              <Text style={{ color: colors.textMuted, marginBottom: spacing.sm }}>Empty</Text>
            )}
            {!locked ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {eligible.length === 0 ? (
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>No eligible {SLOT_POSITION[slot]} on your roster.</Text>
                ) : eligible.map((p) => (
                  <Pressable
                    key={p.id}
                    onPress={() => setSlot(slot, p.id)}
                    style={{
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      borderRadius: 999,
                      marginRight: spacing.sm,
                      backgroundColor: currentId === p.id ? colors.primary : colors.cardAlt,
                      borderWidth: 1,
                      borderColor: currentId === p.id ? colors.primary : colors.border,
                    }}
                  >
                    <Text style={{ color: currentId === p.id ? "#fff" : colors.text, fontSize: 12, fontWeight: "600" }}>
                      {p.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </Card>
        );
      })}

      <Button title={`Save Week ${week} Lineup`} onPress={save} loading={busy} style={{ marginTop: spacing.md }} />
      <View style={{ height: spacing.xxl }} />
    </ScrollView>
  );
}
