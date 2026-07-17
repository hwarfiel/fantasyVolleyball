import React, { useCallback, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Avatar,
  Callout,
  Card,
  Divider,
  EmptyState,
  Icon,
  LiveDot,
  Loading,
  ScreenHeader,
  Segmented,
  StatusPill,
  T,
  Tag,
} from "../components/ui";
import { MatchAPI, apiError } from "../api/client";
import { colors, spacing, proLeagueShort } from "../theme";
import { formatMatchDate, formatMatchTime } from "../utils/datetime";

const LEAGUES = ["MLV", "NCAAW", "NCAAM"];

function TeamLine({ name, sets, winner }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
      <Avatar name={name} size={28} />
      <Text
        style={{ flex: 1, color: winner ? colors.text : colors.textMuted, fontWeight: winner ? "700" : "600", fontSize: 15 }}
        numberOfLines={1}
      >
        {name}
      </Text>
      <Text style={{ color: winner ? colors.primary : colors.textMuted, fontWeight: "900", fontSize: 18, fontVariant: ["tabular-nums"], width: 22, textAlign: "center" }}>
        {sets}
      </Text>
    </View>
  );
}

function MatchWhen({ iso }) {
  const time = formatMatchTime(iso);
  const date = formatMatchDate(iso);
  if (!time && !date) return <StatusPill status="scheduled" />;
  return (
    <View style={{ alignItems: "flex-end" }}>
      <Text style={{ color: colors.text, fontWeight: "800", fontSize: 13, fontVariant: ["tabular-nums"] }}>
        {time}
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: "600", marginTop: 2 }} numberOfLines={1}>
        {date}
      </Text>
    </View>
  );
}

function MatchRow({ m }) {
  const decided = m.status === "final" || m.status === "live";
  const homeWin = decided && m.home_sets > m.away_sets;
  const awayWin = decided && m.away_sets > m.home_sets;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingVertical: spacing.md, gap: spacing.md }}>
      <View style={{ flex: 1, gap: spacing.sm }}>
        <TeamLine name={m.home_team} sets={m.home_sets} winner={homeWin} />
        <TeamLine name={m.away_team} sets={m.away_sets} winner={awayWin} />
      </View>
      <View style={{ width: 92, alignItems: "flex-end" }}>
        {m.status === "scheduled" ? <MatchWhen iso={m.start_time} /> : <StatusPill status={m.status} />}
      </View>
    </View>
  );
}

function Section({ title, live, matches, emptyText }) {
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.xs }}>
        {live ? <LiveDot /> : null}
        <T.H2>{title}</T.H2>
        <View style={{ flex: 1 }} />
        {matches.length ? <Tag label={`${matches.length}`} color={live ? colors.red : colors.textMuted} /> : null}
      </View>
      {matches.length === 0 ? (
        <T.Muted style={{ paddingVertical: spacing.sm }}>{emptyText}</T.Muted>
      ) : (
        matches.map((m, i) => (
          <View key={m.id}>
            {i > 0 ? <Divider /> : null}
            <MatchRow m={m} />
          </View>
        ))
      )}
    </Card>
  );
}

export default function HomeScreen() {
  const [league, setLeague] = useState("MLV");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (lg) => {
    try {
      setError("");
      const { data } = await MatchAPI.dashboard(lg);
      setData(data);
    } catch (e) {
      setError(apiError(e));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      load(league);
    }, [league, load])
  );

  const liveCount = data?.live?.length || 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        brand
        title="Scores"
        subtitle="Today around the net"
        right={
          liveCount ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: colors.redSoft, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 }}>
              <LiveDot />
              <Text style={{ color: colors.red, fontWeight: "800", fontSize: 12 }}>{liveCount} live</Text>
            </View>
          ) : null
        }
      />

      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
        <Segmented
          value={league}
          onChange={setLeague}
          options={LEAGUES.map((lg) => [lg, proLeagueShort[lg]])}
        />
      </View>

      {loading ? (
        <Loading label="Loading scores…" />
      ) : error ? (
        <View style={{ padding: spacing.lg }}>
          <Callout tone="danger" title="Couldn't load scores">{error}</Callout>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: spacing.lg, paddingTop: 0 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => { setRefreshing(true); load(league); }}
              tintColor={colors.primary}
            />
          }
        >
          <Section title="Live" live matches={data.live} emptyText="No live matches right now." />
          <Section title="Upcoming" matches={data.upcoming} emptyText="Nothing scheduled yet." />
          <Section title="Final" matches={data.finished} emptyText="No finished matches yet." />
          {data.live.length + data.upcoming.length + data.finished.length === 0 ? (
            <EmptyState
              icon="calendar-outline"
              title="No matches this week"
              subtitle="Pull to refresh, or check another league up top."
            />
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}
