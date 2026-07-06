import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, Pressable, Text, View } from "react-native";
import { Button, Card, Loading, PositionBadge, T } from "../components/ui";
import { DraftAPI, RosterAPI, LeagueAPI, apiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { colors, spacing } from "../theme";

function Countdown({ deadline }) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const tick = () => {
      if (!deadline) return setLeft(0);
      setLeft(Math.max(0, Math.floor((new Date(deadline) - new Date()) / 1000)));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [deadline]);
  if (!deadline) return null;
  return (
    <Text style={{ color: left < 20 ? colors.red : colors.yellow, fontWeight: "800", fontSize: 22 }}>
      {left}s
    </Text>
  );
}

export default function DraftScreen({ route }) {
  const { leagueId } = route.params;
  const { user } = useAuth();
  const [state, setState] = useState(null);
  const [league, setLeague] = useState(null);
  const [freeAgents, setFreeAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const pollRef = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const [s, fa, lg] = await Promise.all([
        DraftAPI.state(leagueId),
        RosterAPI.freeAgents(leagueId),
        LeagueAPI.get(leagueId),
      ]);
      setState(s.data);
      setFreeAgents(fa.data);
      setLeague(lg.data);
    } catch (e) {
      // keep last state
    } finally {
      setLoading(false);
    }
  }, [leagueId]);

  useEffect(() => {
    refresh();
    pollRef.current = setInterval(refresh, 4000); // live draft polling
    return () => clearInterval(pollRef.current);
  }, [refresh]);

  if (loading || !state || !league) return <Loading />;

  const myTeam = league.teams.find((t) => t.owner_id === user?.id);
  const isAdmin = league.admin_id === user?.id || user?.role === "developer";
  const onClock = state.on_the_clock_team_id;
  const myTurn = myTeam && onClock === myTeam.id;
  const onClockTeam = league.teams.find((t) => t.id === onClock);

  async function start() {
    setBusy(true);
    try { await DraftAPI.start(leagueId); await refresh(); }
    catch (e) { Alert.alert("Error", apiError(e)); }
    finally { setBusy(false); }
  }

  async function pick(playerId) {
    setBusy(true);
    try { await DraftAPI.pick(leagueId, playerId); await refresh(); }
    catch (e) { Alert.alert("Can't pick", apiError(e)); }
    finally { setBusy(false); }
  }

  if (!state.started && state.picks.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: spacing.lg, justifyContent: "center" }}>
        <T.H1 style={{ textAlign: "center", marginBottom: spacing.sm }}>Draft Room</T.H1>
        <T.Muted style={{ textAlign: "center", marginBottom: spacing.xl }}>
          Snake draft · 2 minutes per pick · auto-picks best available on timeout.
        </T.Muted>
        {isAdmin ? (
          <Button title="Start Draft" onPress={start} loading={busy} />
        ) : (
          <T.Muted style={{ textAlign: "center" }}>Waiting for the league admin to start the draft…</T.Muted>
        )}
      </View>
    );
  }

  const header = (
    <Card style={{ backgroundColor: myTurn ? colors.primary + "22" : colors.card }}>
      {state.started ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <View>
            <T.Muted>Pick #{state.current_pick_number}</T.Muted>
            <T.H2>{myTurn ? "You're on the clock!" : `${onClockTeam?.name || "…"} picking`}</T.H2>
          </View>
          <Countdown deadline={state.pick_deadline} />
        </View>
      ) : (
        <T.H2>Draft complete 🎉</T.H2>
      )}
    </Card>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={state.started ? freeAgents : []}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ padding: spacing.lg }}
        ListHeaderComponent={
          <>
            {header}
            <T.H2 style={{ marginBottom: spacing.sm }}>Available Players</T.H2>
          </>
        }
        ListEmptyComponent={<T.Muted>{state.started ? "No players available." : "The draft has ended."}</T.Muted>}
        renderItem={({ item }) => (
          <Pressable disabled={!myTurn || busy} onPress={() => pick(item.id)}>
            <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: colors.card, borderRadius: 10, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border, opacity: myTurn ? 1 : 0.6 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: "700" }}>{item.name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>{item.real_team}</Text>
              </View>
              <PositionBadge position={item.position} />
              {myTurn ? <Text style={{ color: colors.primary, fontWeight: "800", marginLeft: spacing.md }}>DRAFT</Text> : null}
            </View>
          </Pressable>
        )}
      />
    </View>
  );
}
