import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, setToken, getToken } from "../lib/api";

// Holds the signed-in account and its derived access state (from /auth/me) so any page
// can reflect guest / trial / subscriber without re-deriving the rule client-side.
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [me, setMe] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  const refresh = useCallback(async () => {
    if (!getToken()) {
      setMe(null);
      return null;
    }
    try {
      const data = await api.me();
      setMe(data);
      return data;
    } catch {
      // Token invalid/expired — drop it and fall back to guest.
      setToken(null);
      setMe(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await refresh();
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refresh]);

  const login = useCallback(
    async (email, password) => {
      const { access_token } = await api.login(email, password);
      setToken(access_token);
      return refresh();
    },
    [refresh],
  );

  const register = useCallback(
    async (email, password) => {
      const { access_token } = await api.register(email, password);
      setToken(access_token);
      return refresh();
    },
    [refresh],
  );

  const reactivate = useCallback(
    async (email, password) => {
      const { access_token } = await api.reactivate(email, password);
      setToken(access_token);
      return refresh();
    },
    [refresh],
  );

  const logout = useCallback(() => {
    setToken(null);
    setMe(null);
  }, []);

  const value = useMemo(
    () => ({
      me,
      user: me?.user ?? null,
      accessLevel: me?.access_level ?? "guest",
      tier: me?.tier ?? "guest",
      isFullAccess: Boolean(me?.is_full_access),
      loading,
      login,
      register,
      reactivate,
      logout,
      refresh,
    }),
    [me, loading, login, register, reactivate, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
