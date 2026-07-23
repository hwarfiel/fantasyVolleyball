import React, { useCallback, useState } from "react";
import { ScrollView, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Avatar,
  Button,
  Callout,
  Card,
  Divider,
  Icon,
  Loading,
  SectionHeader,
  StatBlock,
  T,
  Tag,
} from "../components/ui";
import { AdminAPI, apiError } from "../api/client";
import { useAuth } from "../context/AuthContext";
import { confirmAction } from "../utils/confirm";
import { parseServerDate } from "../utils/datetime";
import { colors, spacing, proLeagueShort } from "../theme";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const STATUS_TONE = {
  setup: colors.amber,
  drafting: colors.primary,
  active: colors.green,
  completed: colors.textMuted,
};

function formatJoined(value) {
  const d = parseServerDate(value);
  if (!d) return "—";
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

function LeagueRow({ league }) {
  const tone = STATUS_TONE[league.status] || colors.textMuted;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm }}>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <T.Strong numberOfLines={1} style={{ flexShrink: 1 }}>{league.league_name}</T.Strong>
          {league.is_admin ? <Tag label="Commissioner" color={colors.primary} icon="ribbon" /> : null}
        </View>
        <T.Muted style={{ marginTop: 2 }}>
          {proLeagueShort[league.pro_league] || league.pro_league} · {league.team_name}
        </T.Muted>
      </View>
      <Tag label={league.status} color={tone} />
    </View>
  );
}

export default function AdminUserDetailScreen({ route, navigation }) {
  const { userId } = route.params;
  const { user: me } = useAuth();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await AdminAPI.user(userId);
      setUser(data);
    } catch (e) {
      /* handled by empty render */
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const isSelf = me?.id === userId;
  const isDev = user?.role === "developer";

  function confirmDelete() {
    const runs = user.admin_league_count;
    const runsLine = runs
      ? ` Commissioner duties for ${runs} league${runs === 1 ? "" : "s"} they run pass to another member (an empty league is deleted).`
      : "";
    confirmAction({
      title: `Delete ${user.display_name}?`,
      message: `This permanently removes the account and all their teams.${runsLine} This cannot be undone.`,
      confirmLabel: "Delete Account",
      onConfirm: doDelete,
    });
  }

  async function doDelete() {
    setDeleting(true);
    try {
      await AdminAPI.deleteUser(userId);
      navigation.goBack();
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
      setDeleting(false);
    }
  }

  if (loading) return <Loading label="Loading user…" />;
  if (!user) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: spacing.lg }}>
        <Callout tone="danger" title="User not found">This account no longer exists.</Callout>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
        {/* Identity */}
        <Card variant="elevated">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar name={user.display_name || user.email} size={60} />
            <View style={{ flex: 1 }}>
              <T.H2 numberOfLines={1}>{user.display_name}</T.H2>
              <T.Muted numberOfLines={1}>{user.email}</T.Muted>
              <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm }}>
                <Tag
                  label={isDev ? "Developer" : "Member"}
                  color={isDev ? colors.primary : colors.textMuted}
                  solid={isDev}
                  icon={isDev ? "construct" : "person"}
                />
                {isSelf ? <Tag label="You" color={colors.accent} /> : null}
              </View>
            </View>
          </View>

          <Divider style={{ marginVertical: spacing.lg }} />

          <View style={{ flexDirection: "row" }}>
            <View style={{ flex: 1 }}>
              <StatBlock value={user.team_count} label="Leagues" color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <StatBlock value={user.admin_league_count} label="Commissioner" color={colors.accent} />
            </View>
            <View style={{ flex: 1.4 }}>
              <View>
                <T.Strong style={{ fontSize: 15 }}>{formatJoined(user.created_at)}</T.Strong>
                <T.Overline style={{ marginTop: 4 }}>Joined</T.Overline>
              </View>
            </View>
          </View>
        </Card>

        {/* Leagues */}
        <Card>
          <SectionHeader title="Leagues" />
          {user.leagues.length === 0 ? (
            <T.Muted>Not a member of any league.</T.Muted>
          ) : (
            user.leagues.map((lg, i) => (
              <View key={lg.team_id}>
                {i > 0 ? <Divider /> : null}
                <LeagueRow league={lg} />
              </View>
            ))
          )}
        </Card>

        {/* Danger zone */}
        <Card style={{ borderColor: colors.redSoft }}>
          <SectionHeader title="Danger Zone" />
          {isSelf ? (
            <Callout tone="info" icon="shield-checkmark">
              You can't delete your own developer account here — a safeguard against locking
              yourself out.
            </Callout>
          ) : (
            <>
              <Callout tone="danger">
                Deleting this account is permanent. Their teams are removed from every league;
                leagues they run are handed to another member (a co-commissioner first, else the
                longest-tenured member). A league with no one left is deleted.
              </Callout>
              <Button
                title="Delete Account"
                variant="danger"
                icon="trash-outline"
                onPress={confirmDelete}
                loading={deleting}
              />
            </>
          )}
        </Card>
      </ScrollView>
    </View>
  );
}
