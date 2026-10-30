import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errMsg, fmtDate } from "@/lib/api";
import { ROLE_LABEL } from "@/admin/AdminContext";
import { PageTitle } from "@/components/common";
import { StatusPill, Table } from "@/pages/Reports";
import { btn } from "@/admin/ui";
import { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";

export default function Staff() {
  const [rows, setRows] = useState([]);
  const [f, setF] = useState({ username: "", password: "", role: "finance_manager" });
  const load = useCallback(() => api.get("/admin/staff").then((r) => setRows(r.data)), []);
  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admin/staff", f);
      toast.success("Staff account created");
      setF({ username: "", password: "", role: "finance_manager" });
      load();
    } catch (err) { toast.error(errMsg(err)); }
  };
  const toggle = async (s) => {
    try { await api.post(`/admin/staff/${s.id}/toggle`); load(); } catch (e) { toast.error(errMsg(e)); }
  };

  const cols = [["Username", (s) => <b>{s.username}</b>], ["Role", (s) => ROLE_LABEL[s.role]], ["Created", (s) => fmtDate(s.created_at)],
    ["Last login", (s) => fmtDate(s.last_login)], ["Status", (s) => <StatusPill s={s.active ? "active" : "blocked"} />],
    ["Action", (s) => <button data-testid={`admin-toggle-staff-${s.username}`} onClick={() => toggle(s)} className={s.active ? btn.bad : btn.ok}>{s.active ? "Deactivate" : "Activate"}</button>]];

  return (
    <div>
      <PageTitle sub="Super Admin only">Staff & Roles</PageTitle>
      <form onSubmit={create} className="mb-4 grid gap-3 rounded-md border border-rb-line bg-rb-panel p-4 sm:grid-cols-4 sm:items-end" data-testid="admin-staff-form">
        <Field label="Username"><input data-testid="admin-staff-username-input" className={inputCls} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required minLength={4} /></Field>
        <Field label="Password"><input data-testid="admin-staff-password-input" type="password" className={inputCls} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={8} /></Field>
        <Field label="Role">
          <select data-testid="admin-staff-role-select" className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>
            {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <button data-testid="admin-staff-create-button" className={goldBtn}>Add staff</button>
      </form>
      <Table cols={cols} rows={rows} testid="admin-staff-table" />
    </div>
  );
}
