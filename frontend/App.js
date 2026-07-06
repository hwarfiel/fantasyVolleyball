import React from "react";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Text, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { Loading } from "./src/components/ui";
import { colors } from "./src/theme";

import LoginScreen from "./src/screens/LoginScreen";
import SignupScreen from "./src/screens/SignupScreen";
import ResetScreen from "./src/screens/ResetScreen";
import HomeScreen from "./src/screens/HomeScreen";
import LeaguesScreen from "./src/screens/LeaguesScreen";
import CreateLeagueScreen from "./src/screens/CreateLeagueScreen";
import LeagueDetailScreen from "./src/screens/LeagueDetailScreen";
import DraftScreen from "./src/screens/DraftScreen";
import RosterScreen from "./src/screens/RosterScreen";
import LineupScreen from "./src/screens/LineupScreen";
import StandingsScreen from "./src/screens/StandingsScreen";
import ProfileScreen from "./src/screens/ProfileScreen";

const navTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    background: colors.bg,
    card: colors.card,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
    notification: colors.primary,
  },
};

const screenOptions = {
  headerStyle: { backgroundColor: colors.card },
  headerTintColor: colors.text,
  headerTitleStyle: { fontWeight: "700" },
  contentStyle: { backgroundColor: colors.bg },
};

const Tab = createBottomTabNavigator();
const RootStack = createNativeStackNavigator();
const AuthStack = createNativeStackNavigator();
const LeaguesStack = createNativeStackNavigator();

function TabIcon({ label, focused }) {
  return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{label}</Text>;
}

function LeaguesNavigator() {
  return (
    <LeaguesStack.Navigator screenOptions={screenOptions}>
      <LeaguesStack.Screen name="LeaguesList" component={LeaguesScreen} options={{ title: "Leagues" }} />
      <LeaguesStack.Screen name="CreateLeague" component={CreateLeagueScreen} options={{ title: "New League" }} />
      <LeaguesStack.Screen name="LeagueDetail" component={LeagueDetailScreen} options={{ title: "League" }} />
      <LeaguesStack.Screen name="Draft" component={DraftScreen} options={{ title: "Draft" }} />
      <LeaguesStack.Screen name="Roster" component={RosterScreen} options={{ title: "Roster" }} />
      <LeaguesStack.Screen name="Lineup" component={LineupScreen} options={{ title: "Lineup" }} />
      <LeaguesStack.Screen name="Standings" component={StandingsScreen} options={{ title: "Standings" }} />
    </LeaguesStack.Navigator>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tab.Screen name="Home" options={{ tabBarIcon: ({ focused }) => <TabIcon label="🏐" focused={focused} />, headerShown: false }}>
        {() => (
          <RootStack.Navigator screenOptions={screenOptions}>
            <RootStack.Screen name="Scores" component={HomeScreen} />
          </RootStack.Navigator>
        )}
      </Tab.Screen>
      <Tab.Screen
        name="LeaguesTab"
        component={LeaguesNavigator}
        options={{ title: "Leagues", tabBarIcon: ({ focused }) => <TabIcon label="🏆" focused={focused} /> }}
      />
      <Tab.Screen name="Profile" options={{ tabBarIcon: ({ focused }) => <TabIcon label="👤" focused={focused} /> }}>
        {() => (
          <RootStack.Navigator screenOptions={screenOptions}>
            <RootStack.Screen name="ProfileMain" component={ProfileScreen} options={{ title: "Profile" }} />
          </RootStack.Navigator>
        )}
      </Tab.Screen>
    </Tab.Navigator>
  );
}

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={screenOptions}>
      <AuthStack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      <AuthStack.Screen name="Signup" component={SignupScreen} options={{ title: "Sign Up" }} />
      <AuthStack.Screen name="Reset" component={ResetScreen} options={{ title: "Reset Password" }} />
    </AuthStack.Navigator>
  );
}

function Root() {
  const { user, loading } = useAuth();
  if (loading) {
    return <View style={{ flex: 1, backgroundColor: colors.bg }}><Loading /></View>;
  }
  return user ? <MainTabs /> : <AuthNavigator />;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <NavigationContainer theme={navTheme}>
        <StatusBar style="light" />
        <AuthProvider>
          <Root />
        </AuthProvider>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
