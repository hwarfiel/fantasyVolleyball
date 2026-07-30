import axios from "axios";
import Constants from "expo-constants";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// On web the app is served by the backend itself, so "" = same-origin API calls
// (no CORS, no hardcoded domain). Native builds and local web dev can override
// via EXPO_PUBLIC_API_BASE_URL (e.g. http://localhost:8000).
const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ||
  Constants.expoConfig?.extra?.apiBaseUrl ||
  (Platform.OS === "web" ? "" : "http://localhost:8000");

export const api = axios.create({ baseURL: API_BASE_URL, timeout: 15000 });

const TOKEN_KEY = "fv_token";

export async function setToken(token) {
  if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
  else await AsyncStorage.removeItem(TOKEN_KEY);
}

export async function getToken() {
  return AsyncStorage.getItem(TOKEN_KEY);
}

api.interceptors.request.use(async (config) => {
  const token = await getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function apiError(err, fallback = "Something went wrong") {
  return err?.response?.data?.detail || err?.message || fallback;
}

// --- Endpoint helpers ---
export const AuthAPI = {
  signup: (email, password, display_name) =>
    api.post("/auth/signup", { email, password, display_name }),
  login: (email, password) => api.post("/auth/login-json", { email, password }),
  me: () => api.get("/auth/me"),
  updateProfile: (display_name) => api.patch("/auth/me", { display_name }),
  changePassword: (current_password, new_password) =>
    api.post("/auth/change-password", { current_password, new_password }),
  requestReset: (email) => api.post("/auth/password-reset/request", { email }),
  confirmReset: (token, new_password) =>
    api.post("/auth/password-reset/confirm", { token, new_password }),
};

export const MatchAPI = {
  dashboard: (proLeague) =>
    api.get("/matches/dashboard", { params: { pro_league: proLeague } }),
  list: (params) => api.get("/matches", { params }),
};

export const LeagueAPI = {
  create: (payload) => api.post("/leagues", payload),
  mine: () => api.get("/leagues", { params: { mine: true } }),
  publicLeagues: () => api.get("/leagues", { params: { public_only: true } }),
  get: (id) => api.get(`/leagues/${id}`),
  join: (id, payload) => api.post(`/leagues/${id}/join`, payload),
  rename: (id, name) => api.patch(`/leagues/${id}/team`, { name }),
  standings: (id) => api.get(`/leagues/${id}/standings`),
  leaderboard: (id, week) => api.get(`/leagues/${id}/leaderboard/${week}`),
  generateSchedule: (id) => api.post(`/leagues/${id}/schedule`),
  remove: (id) => api.delete(`/leagues/${id}`),
  transferCommissioner: (id, userId) => api.post(`/leagues/${id}/commissioner`, { user_id: userId }),
  addCoCommissioner: (id, userId) => api.post(`/leagues/${id}/co-commissioners`, { user_id: userId }),
  removeCoCommissioner: (id, userId) => api.delete(`/leagues/${id}/co-commissioners/${userId}`),
};

export const RosterAPI = {
  get: (leagueId, teamId) =>
    api.get(`/leagues/${leagueId}/roster`, { params: teamId ? { team_id: teamId } : {} }),
  freeAgents: (leagueId, position) =>
    api.get(`/leagues/${leagueId}/roster/free-agents`, { params: position ? { position } : {} }),
  addDrop: (leagueId, payload) => api.post(`/leagues/${leagueId}/roster/add-drop`, payload),
  lineup: (leagueId, week) => api.get(`/leagues/${leagueId}/roster/lineup/${week}`),
  setLineup: (leagueId, payload) => api.put(`/leagues/${leagueId}/roster/lineup`, payload),
};

export const DraftAPI = {
  state: (leagueId) => api.get(`/leagues/${leagueId}/draft`),
  start: (leagueId) => api.post(`/leagues/${leagueId}/draft/start`),
  pick: (leagueId, playerId) => api.post(`/leagues/${leagueId}/draft/pick`, { player_id: playerId }),
};

export const AdminAPI = {
  stats: () => api.get("/admin/stats"),
  users: () => api.get("/admin/users"),
  user: (id) => api.get(`/admin/users/${id}`),
  deleteUser: (id) => api.delete(`/admin/users/${id}`),
  leagues: () => api.get("/admin/leagues"),
  deleteLeague: (id) => api.delete(`/leagues/${id}`),
  sync: () => api.post("/admin/sync"),
  // Replace the whole player pool with the configured provider's real rosters.
  resync: () => api.post("/admin/resync"),
  // Reconcile the live feed against the drafted pool (spelling-drift diagnostic).
  unmatched: () => api.get("/admin/unmatched"),
  // Live stats-provider switch (ncaa <-> preseason), persisted across restarts.
  getProvider: () => api.get("/admin/provider"),
  setProvider: (provider) => api.post("/admin/provider", { provider }),
};

export { API_BASE_URL };
