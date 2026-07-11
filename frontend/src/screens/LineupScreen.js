import React, { useCallback, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Avatar,
  Button,
  Callout,
  Card,
  Chip,
  Icon,
  Loading,
  PositionBadge,
  ProgressBar,
  T,
  Tag,
} from "../components/ui";
import { RosterAPI, apiError } from "../api/client";
import { colors, spacing, radius } from "../theme";

const STARTER_SLOTS = ["PIN1", "PIN2", "PIN3", "PIN4", "MB1", "MB2", "S1", "S2", "LIB"];
const SLOT_POSITION = { PIN1: "PIN", PIN2: "PIN", PIN3: "PIN", PIN4: "PIN", MB1: "MB", MB2: "MB", S1: "S", S2: "S", LIB: "L" };
const SLOT_LABEL = { PIN1: "Pin 1", PIN2: "Pin 2", PIN3: "Pin 3", PIN4: "Pin 4", MB1: "Middle 1", MB2: "Middle 2", S1: "Setter 1", S2: "Setter 2", LIB: "Libero" };

// Which fantasy week is "current" — mirrors the seed anchor (season starts ~5
// weeks ago). Users can nudge the week to plan ahead.
const DEFAULT_WEEK = 6;

export default function LineupScreen({ route }) {
  const { leagueId } = route.params;
  const insets = useSafeAreaInsets();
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
      Alert.alert("Lineup saved", `Your Week ${week} starters are locked in.`);
      await load();
    } catch (e) {
      Alert.alert("Can't save", apiError(e));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading label="Loading lineup…" />;

  const filled = STARTER_SLOTS.filter((s) => assign[s]).length;
  const emptyOpen = STARTER_SLOTS.filter((s) => !assign[s] && !lockedSlots[s]).length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        {/* Week switcher */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md }}>
          <T.H1>Lineup</T.H1>
          <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.card, borderRadius: 999, borderWidth: 1, borderColor: colors.border }}>
            <Pressable onPress={() => setWeek((w) => Math.max(1, w - 1))} hitSlop={6} style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
              <Icon name="chevron-back" size={18} color={week <= 1 ? colors.textDim : colors.primary} />
            </Pressable>
            <Text style={{ color: colors.text, fontWeight: "800", fontSize: 14, minWidth: 58, textAlign: "center" }}>Week {week}</Text>
            <Pressable onPress={() => setWeek((w) => Math.min(10, w + 1))} hitSlop={6} style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
              <Icon name="chevron-forward" size={18} color={week >= 10 ? colors.textDim : colors.primary} />
            </Pressable>
          </View>
        </View>

        {/* Progress toward a full lineup */}
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm }}>
            <T.Strong>{filled} of {STARTER_SLOTS.length} starters set</T.Strong>
            <Text style={{ color: filled === STARTER_SLOTS.length ? colors.green : colors.textMuted, fontWeight: "800", fontSize: 13 }}>
              {Math.round((filled / STARTER_SLOTS.length) * 100)}%
            </Text>
          </View>
          <ProgressBar value={filled} max={STARTER_SLOTS.length} color={filled === STARTER_SLOTS.length ? colors.green : colors.primary} />
          <T.Muted style={{ marginTop: spacing.sm }}>Only starters score. A slot locks when that player's real match begins.</T.Muted>
        </Card>

        {emptyOpen > 0 ? (
          <Callout tone="warn">
            {`${emptyOpen} open slot${emptyOpen > 1 ? "s" : ""} still empty — that's points left on the table.`}
          </Callout>
        ) : null}

        {STARTER_SLOTS.map((slot) => {
          const eligible = eligibleFor(slot);
          const currentId = assign[slot];
          const current = currentId ? playersById[currentId] : null;
          const locked = lockedSlots[slot];
          const pos = SLOT_POSITION[slot];
          return (
            <Card key={slot} style={{ opacity: locked ? 0.75 : 1, borderColor: current ? colors.border : colors.borderSoft }}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.sm }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <Text style={{ color: colors.textMuted, fontWeight: "800", fontSize: 12, letterSpacing: 0.5 }}>{SLOT_LABEL[slot]}</Text>
                  <PositionBadge position={pos} />
                </View>
                {locked ? <Tag label="Locked" color={colors.amber} icon="lock-closed" iconSet="ion" /> : null}
              </View>

              {current ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: locked ? 0 : spacing.sm }}>
                  <Avatar name={current.name} size={34} color={colors[pos]} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: "700" }} numberOfLines={1}>{current.name}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 12 }}>{current.real_team}</Text>
                  </View>
                </View>
              ) : (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: locked ? 0 : spacing.sm }}>
                  <Icon name="add-circle-outline" size={16} color={colors.textDim} />
                  <Text style={{ color: colors.textDim, fontStyle: "italic" }}>Empty — pick a player below</Text>
                </View>
              )}

              {!locked ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                  {eligible.length === 0 ? (
                    <Text style={{ color: colors.textDim, fontSize: 12, paddingVertical: spacing.sm }}>
                      No eligible {SLOT_LABEL[slot].toLowerCase()} on your roster.
                    </Text>
                  ) : (
                    eligible.map((p) => (
                      <Chip key={p.id} label={p.name} active={currentId === p.id} onPress={() => setSlot(slot, p.id)} color={colors[pos] || colors.primary} />
                    ))
                  )}
                </ScrollView>
              ) : null}
            </Card>
          );
        })}
        <View style={{ height: spacing.xxl }} />
      </ScrollView>

      {/* Sticky save */}
      <View style={{ padding: spacing.lg, paddingBottom: spacing.md + insets.bottom, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.nav }}>
        <Button title={`Save Week ${week} Lineup`} icon="save-outline" onPress={save} loading={busy} size="lg" />
      </View>
    </View>
  );
}
