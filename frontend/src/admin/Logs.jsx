import { useEffect, useState } from "react";
import { api, fmtDate, inr } from "@/lib/api";
import { useAdmin, ROLE_LABEL } from "@/admin/AdminContext";
import { PageTitle } from "@/components/common";
import { Table } from "@/pages/Reports";
import { StatusTabs } from "@/admin/ui";

export default function Logs() {
  const { tick } = useAdmin();
  const [tab, setTab] = useState("audit");
  const [rows, setRows] = useState([]);
  useEffect(() => { api.get(tab === "audit" ? "/admin/audit-logs" : "/admin/transactions").then((r) => setRows(r.data)); }, [tab, tick]);

  const audit = [["Time", (r) => fmtDate(r.created_at)], ["Staff", (r) => <b>{r.admin_username}</b>], ["Role", (r) => ROLE_LABEL[r.role]],
    ["Action", (r) => <span className="font-mono text-rb-gold">{r.action}</span>], ["Details", (r) => r.details || r.target]];
  const ledger = [["Time", (r) => fmtDate(r.created_at)], ["User", (r) => <b>{r.username}</b>], ["Type", (r) => r.type.replace(/_/g, " ")],
    ["Amount", (r) => <span className={`font-mono ${r.amount < 0 ? "text-[#F85149]" : "text-[#3FB950]"}`}>{inr(r.amount)}</span>],
    ["Balance after", (r) => <span className="font-mono">{inr(r.balance_after)}</span>], ["Note", (r) => r.note]];

  return (
    <div>
      <PageTitle sub="Every staff action and every wallet movement">Audit & Ledger</PageTitle>
      <StatusTabs value={tab} onChange={setTab} options={["audit", "ledger"]} />
      <Table cols={tab === "audit" ? audit : ledger} rows={rows} testid={`admin-${tab}-table`} />
    </div>
  );
}
