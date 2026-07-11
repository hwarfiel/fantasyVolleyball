import React, { useCallback, useState } from "react";
import { FlatList, RefreshControl, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Button,
  Card,
  EmptyState,
  Icon,
  Loading,
  ScreenHeader,
  Segmented,
  T,
  Tag,
} from "../components/ui";
import { LeagueAPI, apiError } from "../api/client";
import { colors, spacing, proLeagueLabel, proLeagueShort } from "../theme";

const PRO_COLOR = { MLV: colors.primary, NCAAW: colors.violet, NCAAM: colors.accent };
const STATUS = {
  setup: { label: "Setup", tone: colors.amber },
  drafting: { label: "Drafting", tone: colors.primary },
  active: { label: "Active", tone: colors.green },
  in_season: { label: "In season", tone: colors.green },
  complete: { label: "Complete", tone: colors.textMuted },
  completed: { label: "Complete", tone: colors.textMuted },
};

function metaLine(league) {
  return `${proLeagueShort[league.pro_league] || league.pro_league} · ${
    league.scoring_type === "categories" ? "5-cat" : "Points"
  } · ${league.is_public ? "Public" : "Private"}`;
}

function LeagueCard({ league, onPress }) {
  const accent = PRO_COLOR[league.pro_league] || colors.primary;
  const status = STATUS[league.status] || { label: league.status, tone: colors.textMuted };
  return (
    <Card onPress={onPress} style={{ overflow: "hidden" }}>
      {/* Left accent rail encodes the real league at a glance (recognition) */}
      <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, backgroundColor: accent }} />
      <View style={{ paddingLeft: spacing.sm }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <T.Title style={{ flex: 1 }} numberOfLines={1}>{league.name}</T.Title>
          <Tag label={status.label} color={status.tone} />
        </View>
        <T.Muted style={{ marginTop: 6 }}>{metaLine(league)}</T.Muted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.md }}>
          <Icon name="people-outline" size={15} color={colors.textDim} />
          <Text style={{ color: colors.textDim, fontSize: 12.5, fontWeight: "600" }}>
            Up to {league.max_teams} teams
          </Text>
          <View style={{ flex: 1 }} />
          <Icon name="chevron-forward" size={18} color={colors.textDim} />
        </View>
      </View>
    </Card>
  );
}

export default function LeaguesScreen({ navigation }) {
  const [mine, setMine] = useState([]);
  const [pub, setPub] = useState([]);
  const [tab, setTab] = useState("mine");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const [m, p] = await Promise.all([LeagueAPI.mine(), LeagueAPI.publicLeagues()]);
      setMine(m.data);
      setPub(p.data);
    } catch (e) {
      // silent; empty states cover it
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  const list = tab === "mine" ? mine : pub;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title="Leagues"
        subtitle="Your seasons & new ones to join"
        right={<Button title="New" icon="add" size="sm" fullWidth={false} onPress={() => navigation.navigate("CreateLeague")} />}
      />

      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[["mine", `My Leagues${mine.length ? ` (${mine.length})` : ""}`], ["public", "Discover"]]}
        />
      </View>

      {loading ? (
        <Loading label="Loading leagues…" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={tab === "mine" ? "trophy-outline" : "compass-outline"}
          title={tab === "mine" ? "No leagues yet" : "No public leagues"}
          subtitle={
            tab === "mine"
              ? "Start a league, invite your friends, and draft your roster. It takes about a minute."
              : "There aren't any public leagues to join right now — why not start one?"
          }
          action={<Button title="Create a League" icon="add" onPress={() => navigation.navigate("CreateLeague")} />}
        />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(l) => String(l.id)}
          contentContainerStyle={{ padding: spacing.lg, paddingTop: 0 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <LeagueCard league={item} onPress={() => navigation.navigate("LeagueDetail", { leagueId: item.id, name: item.name })} />
          )}
        />
      )}
    </View>
  );
}
