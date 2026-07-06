import React, { useCallback, useState } from "react";
import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Button, Card, Empty, Loading, T } from "../components/ui";
import { LeagueAPI, apiError } from "../api/client";
import { colors, spacing, proLeagueLabel } from "../theme";

function LeagueCard({ league, onPress }) {
  return (
    <Pressable onPress={onPress}>
      <Card>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <T.H2>{league.name}</T.H2>
          <View style={{ backgroundColor: colors.cardAlt, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
            <Text style={{ color: colors.accent, fontSize: 11, fontWeight: "700" }}>{league.status}</Text>
          </View>
        </View>
        <T.Muted style={{ marginTop: 4 }}>
          {proLeagueLabel[league.pro_league]} · {league.scoring_type} · {league.is_public ? "Public" : "Private"}
        </T.Muted>
      </Card>
    </Pressable>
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
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: spacing.lg }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: spacing.md }}>
        <T.H1>Leagues</T.H1>
        <Button title="+ New" onPress={() => navigation.navigate("CreateLeague")} style={{ paddingVertical: 8 }} />
      </View>

      <View style={{ flexDirection: "row", marginBottom: spacing.md }}>
        {[["mine", "My Leagues"], ["public", "Discover"]].map(([key, label]) => (
          <Pressable key={key} onPress={() => setTab(key)} style={{ marginRight: spacing.lg }}>
            <Text style={{ color: tab === key ? colors.primary : colors.textMuted, fontWeight: "700", fontSize: 15 }}>{label}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <Loading />
      ) : list.length === 0 ? (
        <Empty text={tab === "mine" ? "You haven't joined a league yet." : "No public leagues yet."} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(l) => String(l.id)}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
          renderItem={({ item }) => (
            <LeagueCard league={item} onPress={() => navigation.navigate("LeagueDetail", { leagueId: item.id, name: item.name })} />
          )}
        />
      )}
    </View>
  );
}
