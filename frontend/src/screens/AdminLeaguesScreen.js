import React, { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Button,
  Card,
  EmptyState,
  Field,
  Icon,
  Loading,
  ScreenHeader,
  T,
  Tag,
} from "../components/ui";
import { AdminAPI, apiError } from "../api/client";
import { confirmAction } from "../utils/confirm";
import { colors, spacing, proLeagueShort } from "../theme";

const PRO_COLOR = { MLV: colors.primary, NCAAW: colors.violet, NCAAM: colors.accent };
const STATUS_TONE = {
  setup: colors.amber,
  drafting: colors.primary,
  active: colors.green,
  completed: colors.textMuted,
};

function LeagueRow({ league, onDelete, deleting }) {
  const accent = PRO_COLOR[league.pro_league] || colors.primary;
  const tone = STATUS_TONE[league.status] || colors.textMuted;
  return (
    <Card style={{ overflow: "hidden" }}>
      <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 4, backgroundColor: accent }} />
      <View style={{ paddingLeft: spacing.sm, flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <T.Title numberOfLines={1} style={{ flexShrink: 1 }}>{league.name}</T.Title>
            <Tag label={league.status} color={tone} />
          </View>
          <T.Muted style={{ marginTop: 4 }} numberOfLines={1}>
            {proLeagueShort[league.pro_league] || league.pro_league} · {league.team_count}/{league.max_teams} teams
          </T.Muted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 5, marginTop: 6 }}>
            <Icon name="ribbon-outline" size={13} color={colors.textDim} />
            <T.Muted style={{ fontSize: 12.5 }} numberOfLines={1}>{league.admin_name}</T.Muted>
          </View>
        </View>
        <Button
          title="Delete"
          variant="danger"
          size="sm"
          icon="trash-outline"
          fullWidth={false}
          onPress={onDelete}
          loading={deleting}
        />
      </View>
    </Card>
  );
}

export default function AdminLeaguesScreen({ navigation }) {
  const [leagues, setLeagues] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const load = useCallback(async () => {
    try {
      const { data } = await AdminAPI.leagues();
      setLeagues(data);
    } catch (e) {
      /* empty state covers it */
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return leagues;
    return leagues.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        (l.admin_name || "").toLowerCase().includes(q)
    );
  }, [leagues, query]);

  function confirmDelete(league) {
    confirmAction({
      title: `Delete "${league.name}"?`,
      message: `This permanently deletes the league and all ${league.team_count} team${
        league.team_count === 1 ? "" : "s"
      } — rosters, lineups, drafts, and schedule. This cannot be undone.`,
      confirmLabel: "Delete League",
      onConfirm: () => doDelete(league.id),
    });
  }

  async function doDelete(id) {
    setDeletingId(id);
    try {
      await AdminAPI.deleteLeague(id);
      setLeagues((prev) => prev.filter((l) => l.id !== id));
    } catch (e) {
      confirmAction({
        title: "Couldn't delete",
        message: apiError(e),
        confirmLabel: "OK",
        cancelLabel: "OK",
        destructive: false,
        onConfirm: () => {},
      });
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title="Manage Leagues"
        subtitle={`${leagues.length} league${leagues.length === 1 ? "" : "s"}`}
        left={
          <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
            <Icon name="chevron-back" size={26} color={colors.text} />
          </Pressable>
        }
      />

      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
        <Field
          icon="search"
          placeholder="Search by league or commissioner"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          style={{ marginBottom: 0 }}
        />
      </View>

      {loading ? (
        <Loading label="Loading leagues…" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="trophy-outline"
          title={query ? "No matches" : "No leagues"}
          subtitle={query ? "No leagues match your search." : "No leagues have been created yet."}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(l) => String(l.id)}
          contentContainerStyle={{ padding: spacing.lg, paddingTop: 0 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <LeagueRow league={item} onDelete={() => confirmDelete(item)} deleting={deletingId === item.id} />
          )}
        />
      )}
    </View>
  );
}
