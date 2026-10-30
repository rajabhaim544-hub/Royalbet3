import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { adminSocket } from "@/lib/socket";

const Ctx = createContext(null);
export const ROLE_LABEL = { super_admin: "Super Admin", finance_manager: "Finance Manager", support_agent: "Support Agent" };

export function AdminProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    if (!localStorage.getItem("rb_admin_token")) return setReady(true);
    try {
      const { data } = await api.get("/admin/auth/me");
      setAdmin(data);
    } catch {
      localStorage.removeItem("rb_admin_token");
      setAdmin(null);
    }
    setReady(true);
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!admin) return;
    const s = adminSocket(localStorage.getItem("rb_admin_token"));
    s.on("admin:update", () => setTick((t) => t + 1));
    return () => s.disconnect();
  }, [admin]);

  const signIn = (token, a) => { localStorage.setItem("rb_admin_token", token); setAdmin(a); };
  const signOut = () => { localStorage.removeItem("rb_admin_token"); setAdmin(null); };
  const can = (...roles) => admin && roles.includes(admin.role);

  return <Ctx.Provider value={{ admin, ready, tick, signIn, signOut, can }}>{children}</Ctx.Provider>;
}

export const useAdmin = () => useContext(Ctx);
