import React, { useCallback, useMemo, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Avatar,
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
import { colors, spacing } from "../theme";

function UserRow({ user, onPress }) {
  const isDev = user.role === "developer";
  return (
    <Card onPress={onPress}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar name={user.display_name || user.email} size={44} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <T.Strong numberOfLines={1} style={{ flex: 1 }}>{user.display_name}</T.Strong>
            {isDev ? <Tag label="Dev" color={colors.primary} solid icon="construct" /> : null}
          </View>
          <T.Muted numberOfLines={1}>{user.email}</T.Muted>
        </View>
        <Icon name="chevron-forward" size={18} color={colors.textDim} />
      </View>
    </Card>
  );
}

export default function AdminUsersScreen({ navigation }) {
  const [users, setUsers] = useState([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await AdminAPI.users();
      setUsers(data);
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
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.display_name || "").toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q)
    );
  }, [users, query]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader
        title="Manage Users"
        subtitle={`${users.length} account${users.length === 1 ? "" : "s"}`}
        left={
          <Pressable onPress={() => navigation.goBack()} hitSlop={10}>
            <Icon name="chevron-back" size={26} color={colors.text} />
          </Pressable>
        }
      />

      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.sm }}>
        <Field
          icon="search"
          placeholder="Search by name or email"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          style={{ marginBottom: 0 }}
        />
      </View>

      {loading ? (
        <Loading label="Loading users…" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon="people-outline"
          title={query ? "No matches" : "No users"}
          subtitle={query ? "No accounts match your search." : "There are no user accounts yet."}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(u) => String(u.id)}
          contentContainerStyle={{ padding: spacing.lg, paddingTop: 0 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <UserRow
              user={item}
              onPress={() => navigation.navigate("AdminUserDetail", { userId: item.id, name: item.display_name })}
            />
          )}
        />
      )}
    </View>
  );
}
