import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, Text, View } from "react-native";
import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  Loading,
  LogoMark,
  PositionBadge,
  PressableScale,
  SearchBar,
  T,
  Tag,
} from "../components/ui";
import { DraftAPI, RosterAPI, LeagueAPI, apiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { playerMatches } from "../utils/search";
import { colors, spacing, radius } from "../theme";

const FILTERS = [["ALL", "All"], ["PIN", "Pins"], ["MB", "Middles"], ["S", "Setters"], ["L", "Liberos"]];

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
  const urgent = left < 20;
  return (
    <View style={{ alignItems: "center", minWidth: 62 }}>
      <Text style={{ color: urgent ? colors.red : colors.text, fontWeight: "900", fontSize: 30, fontVariant: ["tabular-nums"] }}>
        {left}
      </Text>
      <Text style={{ color: urgent ? colors.red : colors.textMuted, fontSize: 10, fontWeight: "800", letterSpacing: 1 }}>
        SECONDS
      </Text>
    </View>
  );
}

export default function DraftScreen({ route }) {
  const { leagueId } = route.params;
  const { user } = useAuth();
  const [state, setState] = useState(null);
  const [league, setLeague] = useState(null);
  const [freeAgents, setFreeAgents] = useState([]);
  const [filter, setFilter] = useState("ALL");
  const [query, setQuery] = useState("");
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

  if (loading || !state || !league) return <Loading label="Entering the draft room…" />;

  const myTeam = league.teams.find((t) => t.owner_id === user?.id);
  const isAdmin = league.admin_id === user?.id || user?.role === "developer";
  const onClock = state.on_the_clock_team_id;
  const myTurn = myTeam && onClock === myTeam.id;
  const onClockTeam = league.teams.find((t) => t.id === onClock);
  const numTeams = league.teams.length || 1;
  const round = Math.max(1, Math.ceil((state.current_pick_number || 1) / numTeams));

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

  // --- Pre-draft lobby ---
  if (!state.started && state.picks.length === 0) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: spacing.lg, justifyContent: "center", alignItems: "center" }}>
        <LogoMark size={64} />
        <T.H1 style={{ textAlign: "center", marginTop: spacing.lg, marginBottom: spacing.sm }}>Draft Room</T.H1>
        <T.Muted style={{ textAlign: "center", marginBottom: spacing.xl, maxWidth: 320 }}>
          Snake draft · 2 minutes per pick · best available auto-picks if the clock hits zero.
        </T.Muted>
        <View style={{ flexDirection: "row", gap: spacing.sm, marginBottom: spacing.xl, flexWrap: "wrap", justifyContent: "center" }}>
          <Tag label="Snake order" color={colors.accent} icon="swap-vertical" iconSet="ion" />
          <Tag label="2 min / pick" color={colors.amber} icon="time" iconSet="ion" />
          <Tag label="Auto-pick" color={colors.violet} icon="flash" iconSet="ion" />
        </View>
        {isAdmin ? (
          <Button title="Start Draft" icon="play" onPress={start} loading={busy} size="lg" style={{ minWidth: 220 }} fullWidth={false} />
        ) : (
          <Card style={{ alignItems: "center" }}>
            <T.Muted style={{ textAlign: "center" }}>Waiting for the league admin to start the draft…</T.Muted>
          </Card>
        )}
      </View>
    );
  }

  const players = freeAgents.filter(
    (p) => (filter === "ALL" || p.position === filter) && playerMatches(p, query)
  );

  const header = (
    <>
      {/* On-the-clock banner */}
      <View
        style={{
          borderRadius: radius.lg,
          borderWidth: 1.5,
          borderColor: myTurn ? colors.primary : colors.border,
          backgroundColor: myTurn ? colors.primarySoft : colors.card,
          padding: spacing.lg,
          marginBottom: spacing.lg,
          ...(myTurn ? {} : {}),
        }}
      >
        {state.started ? (
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
            <View style={{ flex: 1 }}>
              <T.Overline style={{ color: myTurn ? colors.primary : colors.textMuted }}>
                Round {round} · Pick #{state.current_pick_number}
              </T.Overline>
              <T.H2 style={{ marginTop: 2 }}>{myTurn ? "You're on the clock!" : `${onClockTeam?.name || "…"} is picking`}</T.H2>
              {!myTurn && onClockTeam?.owner_name ? (
                <Text style={{ color: colors.textMuted, fontSize: 12.5, fontWeight: "600", marginTop: 2 }}>
                  Managed by {onClockTeam.owner_name}
                </Text>
              ) : null}
              {myTurn ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 4 }}>
                  <Icon name="hand-left" size={13} color={colors.primary} />
                  <Text style={{ color: colors.primary, fontSize: 12.5, fontWeight: "700" }}>Tap a player to draft them</Text>
                </View>
              ) : null}
            </View>
            <Countdown deadline={state.pick_deadline} />
          </View>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Icon name="trophy" size={26} color={colors.gold} />
            <View>
              <T.H2>Draft complete</T.H2>
              <T.Muted>Set your lineup and get ready for week one.</T.Muted>
            </View>
          </View>
        )}
      </View>

      {state.started ? (
        <>
          <DraftBoard teams={league.teams} order={state.order} onClockId={onClock} />
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder="Search by player or school"
            style={{ marginBottom: spacing.md }}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.md }}>
            {FILTERS.map(([key, label]) => (
              <Chip
                key={key}
                label={label}
                active={filter === key}
                onPress={() => setFilter(key)}
                color={key === "ALL" ? colors.primary : (colors[key] || colors.primary)}
              />
            ))}
          </View>
          <SectionTitle count={players.length} />
        </>
      ) : null}
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={state.started ? players : []}
        keyExtractor={(p) => String(p.id)}
        contentContainerStyle={{ padding: spacing.lg }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          state.started ? (
            <T.Muted>{query ? `No players match “${query}”.` : "No players match this filter."}</T.Muted>
          ) : (
            <EmptyState icon="trophy-outline" title="That's a wrap" subtitle="The draft has ended. Head to your roster to set a lineup." />
          )
        }
        renderItem={({ item }) => (
          <PressableScale disabled={!myTurn || busy} onPress={() => pick(item.id)} scaleTo={0.98} style={{ marginBottom: spacing.sm }}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                backgroundColor: colors.card,
                borderRadius: radius.md,
                padding: spacing.md,
                borderWidth: 1,
                borderColor: myTurn ? colors.primaryBorder : colors.border,
                opacity: myTurn ? 1 : 0.65,
              }}
            >
              <Avatar name={item.name} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }} numberOfLines={1}>{item.name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>{item.real_team}</Text>
              </View>
              <PositionBadge position={item.position} />
              {myTurn ? (
                <View style={{ backgroundColor: colors.primary, paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: 999 }}>
                  <Text style={{ color: colors.onPrimary, fontWeight: "800", fontSize: 12 }}>DRAFT</Text>
                </View>
              ) : (
                <Icon name="add-circle-outline" size={22} color={colors.textDim} />
              )}
            </View>
          </PressableScale>
        )}
      />
    </View>
  );
}

function SectionTitle({ count }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.sm }}>
      <T.H2>Best Available</T.H2>
      <Tag label={`${count}`} color={colors.textMuted} />
    </View>
  );
}

// Draft board: every roster in pick order, each labeled with the user who
// controls it, highlighting whoever is currently on the clock.
function DraftBoard({ teams, order, onClockId }) {
  const byId = Object.fromEntries(teams.map((t) => [t.id, t]));
  const ordered = ((order && order.length ? order : teams.map((t) => t.id)))
    .map((id) => byId[id])
    .filter(Boolean);
  if (!ordered.length) return null;
  return (
    <Card style={{ marginBottom: spacing.lg }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.xs }}>
        <T.H2>Draft Board</T.H2>
        <Tag label={`${ordered.length} teams`} color={colors.textMuted} />
      </View>
      {ordered.map((t, i) => {
        const onClock = t.id === onClockId;
        return (
          <View
            key={t.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
              paddingVertical: spacing.sm,
              borderTopWidth: i > 0 ? 1 : 0,
              borderTopColor: colors.borderSoft,
            }}
          >
            <Text style={{ color: colors.textDim, fontWeight: "800", fontSize: 12, width: 20, textAlign: "center", fontVariant: ["tabular-nums"] }}>
              {i + 1}
            </Text>
            <Avatar name={t.name} size={30} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "700", fontSize: 14 }} numberOfLines={1}>{t.name}</Text>
              {t.owner_name ? (
                <Text style={{ color: colors.textMuted, fontSize: 11.5, fontWeight: "600" }} numberOfLines={1}>{t.owner_name}</Text>
              ) : null}
            </View>
            {onClock ? <Tag label="On the clock" color={colors.primary} solid /> : null}
          </View>
        );
      })}
    </Card>
  );
}
