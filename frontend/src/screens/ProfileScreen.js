import React, { useCallback, useState } from "react";
import { Alert, Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import {
  Avatar,
  Button,
  Callout,
  Card,
  Divider,
  Field,
  Icon,
  ScreenHeader,
  SectionHeader,
  StatBlock,
  T,
  Tag,
} from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { AdminAPI, API_BASE_URL, AuthAPI, apiError } from "../api/client";
import { colors, spacing } from "../theme";

export default function ProfileScreen({ navigation }) {
  const { user, logout, refreshUser } = useAuth();
  const [stats, setStats] = useState(null);
  const [providerInfo, setProviderInfo] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [checking, setChecking] = useState(false);
  const isDev = user?.role === "developer";

  const loadStats = useCallback(async () => {
    if (!isDev) return;
    try {
      const [{ data: s }, { data: p }] = await Promise.all([AdminAPI.stats(), AdminAPI.getProvider()]);
      setStats(s);
      setProviderInfo(p);
    } catch (e) {
      /* ignore */
    }
  }, [isDev]);

  useFocusEffect(useCallback(() => { loadStats(); }, [loadStats]));

  async function sync() {
    setSyncing(true);
    try {
      await AdminAPI.sync();
      Alert.alert("Synced", "Players and matches refreshed from the provider.");
      loadStats();
    } catch (e) {
      Alert.alert("Error", apiError(e));
    } finally {
      setSyncing(false);
    }
  }

  async function switchProvider(name) {
    if (providerInfo?.active === name || switching) return;
    setSwitching(true);
    try {
      const { data } = await AdminAPI.setProvider(name);
      setProviderInfo(data);
      Alert.alert("Provider switched", `Now using "${name}". Tap Sync to load its player pool.`);
    } catch (e) {
      Alert.alert("Error", apiError(e));
    } finally {
      setSwitching(false);
    }
  }

  async function checkUnmatched() {
    setChecking(true);
    try {
      const { data } = await AdminAPI.unmatched();
      const dirty = (data.leagues || []).filter((l) => l.unmatched_feed_count > 0);
      if (dirty.length === 0) {
        Alert.alert("All matched ✓", "Every live stat line maps to a drafted player — no name/team spelling drift.");
      } else {
        const body = dirty
          .map((l) => {
            const teams = l.suspect_teams.slice(0, 6).join(", ");
            return `${l.pro_league}: ${l.unmatched_feed_count} unmatched` + (teams ? `\n  teams: ${teams}` : "");
          })
          .join("\n\n");
        Alert.alert("Unmatched feed stats", `${body}\n\nFix these team/player spellings in the roster file so their stats score.`);
      }
    } catch (e) {
      Alert.alert("Error", apiError(e));
    } finally {
      setChecking(false);
    }
  }

  const METRICS = stats
    ? [
        { label: "Users", value: stats.total_users },
        { label: "Leagues", value: stats.total_leagues },
        { label: "Active", value: stats.active_leagues },
        { label: "Teams", value: stats.total_teams },
        { label: "Players", value: stats.total_players },
      ]
    : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScreenHeader title="Profile" />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: 0 }}>
        {/* Identity */}
        <Card variant="elevated">
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar name={user?.display_name || "Player"} size={60} />
            <View style={{ flex: 1 }}>
              <T.H2 numberOfLines={1}>{user?.display_name}</T.H2>
              <T.Muted numberOfLines={1}>{user?.email}</T.Muted>
              <View style={{ flexDirection: "row", marginTop: spacing.sm }}>
                <Tag label={isDev ? "Developer" : "Member"} color={isDev ? colors.primary : colors.textMuted} solid={isDev} icon={isDev ? "construct" : "person"} iconSet="ion" />
              </View>
            </View>
          </View>
        </Card>

        {/* Account management */}
        <AccountCard user={user} refreshUser={refreshUser} />

        {/* Developer dashboard */}
        {isDev ? (
          <Card>
            <SectionHeader title="Developer Dashboard" />
            {stats ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: spacing.lg }}>
                {METRICS.map((m) => (
                  <View key={m.label} style={{ width: "33%" }}>
                    <StatBlock value={m.value} label={m.label} color={colors.primary} />
                  </View>
                ))}
              </View>
            ) : (
              <T.Muted>Loading metrics…</T.Muted>
            )}

            {stats?.most_drafted?.length ? (
              <View style={{ marginTop: spacing.lg }}>
                <T.Overline style={{ marginBottom: spacing.sm }}>Most drafted</T.Overline>
                {stats.most_drafted.slice(0, 5).map((p, i) => (
                  <View key={p.player_id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 5 }}>
                    <Text style={{ color: colors.textDim, fontWeight: "800", width: 18, fontVariant: ["tabular-nums"] }}>{i + 1}</Text>
                    <Text style={{ color: colors.text, flex: 1, fontWeight: "600" }} numberOfLines={1}>{p.name}</Text>
                    <Tag label={`${p.times_drafted}×`} color={colors.accent} />
                  </View>
                ))}
              </View>
            ) : null}

            <Divider style={{ marginVertical: spacing.lg }} />

            <T.Overline style={{ marginBottom: spacing.sm }}>Management</T.Overline>
            <ManageRow
              icon="people-outline"
              label="Manage Users"
              hint="Inspect accounts & leagues, remove users"
              onPress={() => navigation.navigate("AdminUsers")}
            />
            <Divider style={{ marginVertical: 2 }} />
            <ManageRow
              icon="trophy-outline"
              label="Manage Leagues"
              hint="Browse and delete any league"
              onPress={() => navigation.navigate("AdminLeagues")}
            />

            <Divider style={{ marginVertical: spacing.lg }} />

            <T.Overline style={{ marginBottom: spacing.sm }}>Stats Provider</T.Overline>
            {providerInfo ? (
              <>
                <Callout tone={providerInfo.overridden ? "warn" : "info"} icon="server-outline">
                  {`Active: ${providerInfo.active}` + (providerInfo.overridden ? " · live override" : " · env default")}
                </Callout>
                <View style={{ flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm }}>
                  <Button
                    title="NCAA"
                    fullWidth={false}
                    variant={providerInfo.active === "ncaa" ? "primary" : "secondary"}
                    loading={switching}
                    onPress={() => switchProvider("ncaa")}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title="Preseason"
                    fullWidth={false}
                    variant={providerInfo.active === "preseason" ? "primary" : "secondary"}
                    loading={switching}
                    onPress={() => switchProvider("preseason")}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            ) : (
              <T.Muted>Loading provider…</T.Muted>
            )}

            <Button title="Sync Stats Provider" variant="secondary" icon="sync" onPress={sync} loading={syncing} style={{ marginTop: spacing.md }} />
            <Button title="Check Unmatched Stats" variant="secondary" icon="git-compare-outline" onPress={checkUnmatched} loading={checking} style={{ marginTop: spacing.sm }} />
          </Card>
        ) : null}

        {/* Legal */}
        <Card padded={false}>
          <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
            <T.Overline>About & Legal</T.Overline>
          </View>
          <LinkRow icon="shield-checkmark-outline" label="Privacy Policy" onPress={() => Linking.openURL(`${API_BASE_URL}/privacy`)} />
          <Divider style={{ marginHorizontal: spacing.lg }} />
          <LinkRow icon="document-text-outline" label="Terms of Service" onPress={() => Linking.openURL(`${API_BASE_URL}/terms`)} />
        </Card>

        <Button title="Log Out" variant="danger" icon="log-out-outline" onPress={logout} style={{ marginTop: spacing.sm }} />
        <Text style={{ color: colors.textDim, textAlign: "center", marginTop: spacing.lg, fontSize: 12 }}>
          Fantasy Volleyball · v1.0.0
        </Text>
      </ScrollView>
    </View>
  );
}

function AccountCard({ user, refreshUser }) {
  const [name, setName] = useState(user?.display_name || "");
  const [savingName, setSavingName] = useState(false);

  const [showPw, setShowPw] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwError, setPwError] = useState("");
  const [savingPw, setSavingPw] = useState(false);

  const nameChanged = name.trim() && name.trim() !== user?.display_name;

  async function saveName() {
    setSavingName(true);
    try {
      await AuthAPI.updateProfile(name.trim());
      await refreshUser();
      Alert.alert("Saved", "Your display name has been updated.");
    } catch (e) {
      Alert.alert("Error", apiError(e));
    } finally {
      setSavingName(false);
    }
  }

  async function changePassword() {
    setPwError("");
    if (next.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (next !== confirm) {
      setPwError("New passwords don't match.");
      return;
    }
    setSavingPw(true);
    try {
      await AuthAPI.changePassword(current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setShowPw(false);
      Alert.alert("Password updated", "Your password has been changed.");
    } catch (e) {
      setPwError(apiError(e, "Could not change password"));
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <Card>
      <SectionHeader title="Account" />
      <Field
        label="Display name"
        icon="person-outline"
        value={name}
        onChangeText={setName}
        maxLength={60}
        placeholder="Your name"
      />
      <Button
        title="Save name"
        variant="secondary"
        icon="checkmark"
        onPress={saveName}
        loading={savingName}
        disabled={!nameChanged}
      />

      <Divider style={{ marginVertical: spacing.lg }} />

      {showPw ? (
        <View>
          <Field
            label="Current password"
            icon="lock-closed-outline"
            value={current}
            onChangeText={setCurrent}
            secureTextEntry
            placeholder="••••••••"
          />
          <Field
            label="New password"
            icon="key-outline"
            value={next}
            onChangeText={setNext}
            secureTextEntry
            placeholder="At least 8 characters"
          />
          <Field
            label="Confirm new password"
            icon="key-outline"
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            placeholder="Re-enter new password"
          />
          {pwError ? <Callout tone="danger">{pwError}</Callout> : null}
          <Button title="Update password" icon="shield-checkmark" onPress={changePassword} loading={savingPw} />
          <Button
            title="Cancel"
            variant="ghost"
            onPress={() => {
              setShowPw(false);
              setPwError("");
              setCurrent("");
              setNext("");
              setConfirm("");
            }}
            style={{ marginTop: spacing.xs }}
          />
        </View>
      ) : (
        <Button title="Change Password" variant="secondary" icon="lock-closed-outline" onPress={() => setShowPw(true)} />
      )}
    </Card>
  );
}

function ManageRow({ icon, label, hint, onPress }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md }}>
      <View
        style={{
          width: 38,
          height: 38,
          borderRadius: 11,
          backgroundColor: colors.primarySoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={icon} size={19} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }}>{label}</Text>
        {hint ? <Text style={{ color: colors.textDim, fontSize: 12.5, marginTop: 1 }}>{hint}</Text> : null}
      </View>
      <Icon name="chevron-forward" size={18} color={colors.textDim} />
    </Pressable>
  );
}

function LinkRow({ icon, label, onPress }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md }}>
      <Icon name={icon} size={20} color={colors.textMuted} />
      <Text style={{ color: colors.text, fontWeight: "600", flex: 1 }}>{label}</Text>
      <Icon name="chevron-forward" size={18} color={colors.textDim} />
    </Pressable>
  );
}
