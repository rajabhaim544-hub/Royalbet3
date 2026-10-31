import { Navigate, NavLink, Outlet } from "react-router-dom";
import { LayoutDashboard, ArrowDownToLine, ArrowUpFromLine, Users, Gavel, ScrollText, UserCog, Settings, LogOut, Sparkles } from "lucide-react";
import { useAdmin, ROLE_LABEL } from "@/admin/AdminContext";
import { Logo } from "@/components/layout/Header";

const ALL = ["super_admin", "finance_manager", "support_agent"];
const FIN = ["super_admin", "finance_manager"];
export const ADMIN_NAV = [
  ["Overview", "/admin", LayoutDashboard, ALL, true],
  ["Deposits", "/admin/deposits", ArrowDownToLine, ALL],
  ["Withdrawals", "/admin/withdrawals", ArrowUpFromLine, ALL],
  ["Users", "/admin/users", Users, ALL],
  ["Bet Settlement", "/admin/markets", Gavel, FIN],
  ["Fancy Markets", "/admin/fancy", Sparkles, FIN],
  ["Audit & Ledger", "/admin/logs", ScrollText, FIN],
  ["Staff", "/admin/staff", UserCog, ["super_admin"]],
  ["Settings", "/admin/settings", Settings, ALL],
];

export default function AdminLayout() {
  const { admin, ready, signOut } = useAdmin();
  if (!ready) return null;
  if (!admin) return <Navigate to="/admin/login" replace />;
  const items = ADMIN_NAV.filter(([, , , roles]) => roles.includes(admin.role));

  return (
    <div className="flex min-h-screen bg-rb-bg">
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-rb-line bg-rb-panel">
        <div className="p-4"><Logo to="/admin" /></div>
        <p className="px-4 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-rb-muted">Control Room</p>
        <nav className="flex-1">
          {items.map(([l, to, Icon, , end]) => (
            <NavLink key={to} to={to} end={end} data-testid={`admin-nav-${l.toLowerCase().replace(/[^a-z]+/g, "-")}`}
              className={({ isActive }) => `flex items-center gap-3 border-l-2 px-4 py-2.5 text-sm transition-colors ${isActive ? "border-rb-gold bg-rb-bg text-white" : "border-transparent text-rb-muted hover:text-white"}`}>
              <Icon className="h-4 w-4" /> {l}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-rb-line p-4">
          <p className="text-sm font-semibold" data-testid="admin-current-username">{admin.username}</p>
          <p className="text-[11px] text-rb-gold" data-testid="admin-current-role">{ROLE_LABEL[admin.role]}</p>
          <button data-testid="admin-logout-button" onClick={signOut} className="mt-3 flex items-center gap-2 text-xs text-rb-muted hover:text-[#F85149]"><LogOut className="h-4 w-4" /> Sign out</button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="sticky top-0 z-30 flex items-center gap-2 overflow-x-auto border-b border-rb-line bg-rb-panel/95 px-3 py-2 backdrop-blur no-scrollbar lg:hidden">
          {items.map(([l, to, Icon, , end]) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `flex shrink-0 items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs ${isActive ? "bg-rb-gold text-rb-bg" : "text-rb-muted"}`}>
              <Icon className="h-3.5 w-3.5" /> {l}
            </NavLink>
          ))}
          <button onClick={signOut} className="ml-auto shrink-0 text-rb-muted"><LogOut className="h-4 w-4" /></button>
        </div>
        <main className="p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
