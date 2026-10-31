import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, fmtDate, inr } from "@/lib/api";
import { useAdmin } from "@/admin/AdminContext";
import { PageTitle } from "@/components/common";
import { StatusPill, Table } from "@/pages/Reports";
import { btn, InputDialog } from "@/admin/ui";
import { inputCls } from "@/pages/auth/AuthShell";

export default function UsersPage() {
  const { can } = useAdmin();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [adjusting, setAdjusting] = useState(null);

  const load = useCallback(() => api.get(`/admin/users?q=${encodeURIComponent(q)}`).then((r) => setRows(r.data)), [q]);
  useEffect(() => { const t = setTimeout(load, 300); return () => clearTimeout(t); }, [load]);

  const toggle = async (u) => {
    try {
      await api.post(`/admin/users/${u.id}/status`, { status: u.status === "blocked" ? "active" : "blocked" });
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const adjust = async (val) => {
    const [amt, ...note] = val.split(" ");
    if (isNaN(Number(amt))) { toast.error("Format: <amount> <note>, e.g. 500 goodwill credit"); return false; }
    try {
      await api.post(`/admin/users/${adjusting.id}/adjust`, { amount: Number(amt), note: note.join(" ") || "manual adjustment" });
      toast.success("Balance adjusted");
      load();
      return true;
    } catch (e) { toast.error(errMsg(e)); return false; }
  };

  const cols = [
    ["Username", (u) => <b>{u.username}</b>], ["Email", (u) => u.email || "-"], ["WhatsApp", (u) => u.phone || "-"], ["Campaign", (u) => u.campaign_code || "-"],
    ["Balance", (u) => <span className="font-mono">{inr(u.balance)}</span>], ["Exposure", (u) => <span className="font-mono text-[#F85149]">{inr(u.exposure)}</span>],
    ["Cashable", (u) => <span className="font-mono text-[#3FB950]">{inr(u.cashable)}</span>],
    ["Turnover", (u) => <span className="font-mono">{inr(u.turnover_done)} / {inr(u.turnover_required)}</span>],
    ["Joined", (u) => fmtDate(u.created_at)], ["Status", (u) => <StatusPill s={u.status} />],
    ["Action", (u) => (
      <div className="flex gap-1.5">
        {can("super_admin", "support_agent") && <button data-testid={`admin-toggle-user-${u.username}`} onClick={() => toggle(u)} className={u.status === "blocked" ? btn.ok : btn.bad}>{u.status === "blocked" ? "Unblock" : "Block"}</button>}
        {can("super_admin") && <button data-testid={`admin-adjust-user-${u.username}`} onClick={() => setAdjusting(u)} className={btn.ghost}>Adjust</button>}
      </div>
    )],
  ];

  return (
    <div>
      <PageTitle sub={`${rows.length} registered ${rows.length === 1 ? "user" : "users"}`}>Users</PageTitle>
      <div className="relative mb-3 max-w-sm">
        <Search className="absolute left-3 top-3 h-4 w-4 text-rb-muted" />
        <input data-testid="admin-users-search-input" className={`${inputCls} pl-9`} placeholder="Search username, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Table cols={cols} rows={rows} testid="admin-users-table" />
      <InputDialog open={!!adjusting} onClose={() => setAdjusting(null)} title={`Adjust ${adjusting?.username}`} label="Amount and note (negative to debit)"
        placeholder="500 goodwill credit" confirm="Apply adjustment" tone="ok" onSubmit={adjust} />
    </div>
  );
}
