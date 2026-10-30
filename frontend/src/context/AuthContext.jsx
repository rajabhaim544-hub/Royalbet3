import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { getSocket, reconnectSocket } from "@/lib/socket";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState(null);

  const refresh = useCallback(async () => {
    if (!localStorage.getItem("rb_token")) {
      setUser(null);
      setReady(true);
      return;
    }
    try {
      const { data } = await api.get("/auth/me");
      setUser(data);
    } catch (e) {
      if ([401, 403].includes(e?.response?.status)) {
        localStorage.removeItem("rb_token");
        setUser(null);
      }
    }
    setReady(true);
  }, []);

  useEffect(() => {
    refresh();
    api.get("/config").then((r) => setConfig(r.data)).catch(() => {});
  }, [refresh]);

  useEffect(() => {
    const s = getSocket();
    s.on("wallet", refresh);
    return () => s.off("wallet", refresh);
  }, [refresh]);

  const signIn = (token, u) => {
    localStorage.setItem("rb_token", token);
    setUser(u);
    reconnectSocket();
  };
  const logout = () => {
    localStorage.removeItem("rb_token");
    setUser(null);
    reconnectSocket();
  };

  return (
    <AuthCtx.Provider value={{ user, ready, config, refresh, signIn, logout }}>{children}</AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
