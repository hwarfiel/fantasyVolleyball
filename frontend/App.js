import React from "react";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";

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
import AdminUsersScreen from "./src/screens/AdminUsersScreen";
import AdminUserDetailScreen from "./src/screens/AdminUserDetailScreen";
import AdminLeaguesScreen from "./src/screens/AdminLeaguesScreen";

const navTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    background: colors.bg,
    card: colors.nav,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
    notification: colors.primary,
  },
};

// Flat, modern navigator chrome (no drop shadow line under headers).
const screenOptions = {
  headerStyle: { backgroundColor: colors.nav },
  headerTintColor: colors.text,
  headerTitleStyle: { fontWeight: "800", fontSize: 17, letterSpacing: -0.3 },
  headerShadowVisible: false,
  headerBackTitleVisible: false,
  contentStyle: { backgroundColor: colors.bg },
};

const Tab = createBottomTabNavigator();
const RootStack = createNativeStackNavigator();
const AuthStack = createNativeStackNavigator();
const LeaguesStack = createNativeStackNavigator();

function LeaguesNavigator() {
  return (
    <LeaguesStack.Navigator screenOptions={screenOptions}>
      <LeaguesStack.Screen name="LeaguesList" component={LeaguesScreen} options={{ headerShown: false, title: "Leagues" }} />
      <LeaguesStack.Screen name="CreateLeague" component={CreateLeagueScreen} options={{ title: "New League" }} />
      <LeaguesStack.Screen name="LeagueDetail" component={LeagueDetailScreen} options={{ title: "League" }} />
      <LeaguesStack.Screen name="Draft" component={DraftScreen} options={{ title: "Draft Room" }} />
      <LeaguesStack.Screen name="Roster" component={RosterScreen} options={{ title: "Roster" }} />
      <LeaguesStack.Screen name="Lineup" component={LineupScreen} options={{ title: "Lineup" }} />
      <LeaguesStack.Screen name="Standings" component={StandingsScreen} options={{ title: "Standings" }} />
    </LeaguesStack.Navigator>
  );
}

function HomeNavigator() {
  return (
    <RootStack.Navigator screenOptions={screenOptions}>
      <RootStack.Screen name="Scores" component={HomeScreen} options={{ headerShown: false, title: "Scores" }} />
    </RootStack.Navigator>
  );
}

function ProfileNavigator() {
  return (
    <RootStack.Navigator screenOptions={screenOptions}>
      <RootStack.Screen name="ProfileMain" component={ProfileScreen} options={{ headerShown: false, title: "Profile" }} />
      <RootStack.Screen name="AdminUsers" component={AdminUsersScreen} options={{ headerShown: false, title: "Manage Users" }} />
      <RootStack.Screen
        name="AdminUserDetail"
        component={AdminUserDetailScreen}
        options={({ route }) => ({ title: route?.params?.name || "User" })}
      />
      <RootStack.Screen name="AdminLeagues" component={AdminLeaguesScreen} options={{ headerShown: false, title: "Manage Leagues" }} />
    </RootStack.Navigator>
  );
}

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.nav,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          paddingTop: 6,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textDim,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700" },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeNavigator}
        options={{
          title: "Scores",
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="volleyball" size={size ?? 24} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="LeaguesTab"
        component={LeaguesNavigator}
        options={{
          title: "Leagues",
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons name={focused ? "trophy" : "trophy-outline"} size={size ?? 24} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileNavigator}
        options={{
          title: "Profile",
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons name={focused ? "person" : "person-outline"} size={size ?? 24} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

function AuthNavigator() {
  return (
    <AuthStack.Navigator screenOptions={screenOptions}>
      <AuthStack.Screen name="Login" component={LoginScreen} options={{ headerShown: false, title: "Log In" }} />
      <AuthStack.Screen name="Signup" component={SignupScreen} options={{ headerShown: false, title: "Sign Up" }} />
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
      <NavigationContainer
        theme={navTheme}
        documentTitle={{
          // Browser tab / bookmark title. Reads "Fantasy Volleyball" on the
          // base app and "<Page> · Fantasy Volleyball" on a specific screen.
          formatter: (options, route) => {
            const page = options?.title ?? route?.name;
            return page ? `${page} · Fantasy Volleyball` : "Fantasy Volleyball";
          },
        }}
      >
        <StatusBar style="light" />
        <AuthProvider>
          <Root />
        </AuthProvider>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
