import React, { createContext, useContext, useEffect, useState } from "react";
import { AuthAPI, setToken, getToken } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (token) {
        try {
          const { data } = await AuthAPI.me();
          setUser(data);
        } catch {
          await setToken(null);
        }
      }
      setLoading(false);
    })();
  }, []);

  async function login(email, password) {
    const { data } = await AuthAPI.login(email, password);
    await setToken(data.access_token);
    const me = await AuthAPI.me();
    setUser(me.data);
    return me.data;
  }

  async function signup(email, password, displayName) {
    const { data } = await AuthAPI.signup(email, password, displayName);
    await setToken(data.access_token);
    const me = await AuthAPI.me();
    setUser(me.data);
    return me.data;
  }

  async function logout() {
    await setToken(null);
    setUser(null);
  }

  async function refreshUser() {
    const { data } = await AuthAPI.me();
    setUser(data);
    return data;
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
