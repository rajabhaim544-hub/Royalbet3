import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { api, fmtDate, inr } from "@/lib/api";
import { PageTitle, Empty } from "@/components/common";
import { useAuth } from "@/context/AuthContext";
import { Progress } from "@/components/ui/progress";

export const StatusPill = ({ s }) => {
  const c = { pending: "bg-[#D29922]/15 text-[#D29922]", approved: "bg-[#2EA043]/15 text-[#3FB950]", won: "bg-[#2EA043]/15 text-[#3FB950]",
    rejected: "bg-[#F85149]/15 text-[#F85149]", lost: "bg-[#F85149]/15 text-[#F85149]", open: "bg-back/15 text-back", void: "bg-rb-line text-rb-muted",
    active: "bg-[#2EA043]/15 text-[#3FB950]", blocked: "bg-[#F85149]/15 text-[#F85149]" }[s] || "bg-rb-line text-rb-muted";
  return <span className={`rounded-sm px-1.5 py-0.5 text-[10px] font-bold uppercase ${c}`}>{s === "approved" ? "Approved" : s}</span>;
};

const money = (v) => <span className={`font-mono ${v < 0 ? "text-[#F85149]" : v > 0 ? "text-[#3FB950]" : ""}`}>{inr(v)}</span>;

export const methodLabel = (r) => r.upi
  ? <span>UPI {r.upi.label} <span className="font-mono text-[10px] text-rb-muted">{r.upi.upi_id}</span></span>
  : r.method.replace("_", " ").toUpperCase();

const COLS = {
  deposits: [["Date", (r) => fmtDate(r.created_at)], ["Method", (r) => methodLabel(r)], ["Amount", (r) => inr(r.amount)],
    ["Ref", (r) => <span className="font-mono">{r.reference || "-"}</span>], ["Status", (r) => <StatusPill s={r.status} />], ["Note", (r) => r.reason || "-"]],
  withdrawals: [["Date", (r) => fmtDate(r.created_at)], ["Method", (r) => r.method.toUpperCase()], ["Amount", (r) => inr(r.amount)],
    ["Status", (r) => <StatusPill s={r.status === "rejected" ? "rejected" : r.status} />], ["Note", (r) => r.reason || r.payout_ref || "-"]],
  bets: [["Placed", (r) => fmtDate(r.created_at)], ["Market", (r) => r.match_name], ["Selection", (r) => <><b>{r.runner}</b> <span className={["back", "yes"].includes(r.side) ? "text-back" : "text-lay"}>{r.side.toUpperCase()}{r.market_type === "fancy" ? ` ${r.line}` : ""}</span></>],
    ["Odds", (r) => <span className="font-mono">{r.market_type === "fancy" ? r.odds : r.odds.toFixed(2)}</span>], ["Stake", (r) => inr(r.stake)], ["Status", (r) => <StatusPill s={r.status} />], ["Result", (r) => r.result || "-"], ["P/L", (r) => money(r.pnl)]],
  transactions: [["Date", (r) => fmtDate(r.created_at)], ["Type", (r) => r.type.replace(/_/g, " ")], ["Amount", (r) => money(r.amount)], ["Balance", (r) => inr(r.balance_after)], ["Note", (r) => r.note]],
  pl: [["Settled", (r) => fmtDate(r.settled_at)], ["Market", (r) => r.match_name], ["Selection", (r) => `${r.runner} (${r.side}${r.market_type === "fancy" ? ` ${r.line}` : ""})`], ["Result", (r) => <StatusPill s={r.status} />], ["P/L", (r) => money(r.pnl)]],
  turnover: [["Date", (r) => fmtDate(r.created_at)], ["Market", (r) => r.match_name], ["Sport", (r) => r.sport], ["Stake (turnover)", (r) => inr(r.stake)]],
  "deposit-turnover": [["Approved", (r) => fmtDate(r.reviewed_at)], ["Method", (r) => r.method], ["Amount", (r) => inr(r.amount)], ["Bonus", (r) => r.bonus_type]],
};
COLS.statement = COLS.transactions;

const TITLES = { deposits: "Deposit History", withdrawals: "Withdraw History", bets: "My Bets", statement: "Account Statement", pl: "P/L Statement",
  transactions: "My Transactions", turnover: "Turnover History", "deposit-turnover": "Deposit Turnover" };

export function Table({ cols, rows, testid }) {
  if (!rows.length) return <Empty text="No records yet." />;
  return (
    <div className="overflow-x-auto rounded-md border border-rb-line bg-rb-panel" data-testid={testid}>
      <table className="w-full text-xs">
        <thead><tr className="border-b border-rb-line text-left text-[10px] uppercase tracking-wider text-rb-muted">{cols.map(([h]) => <th key={h} className="whitespace-nowrap px-3 py-2.5 font-semibold">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.id || i} className="border-b border-rb-line/60 last:border-0 hover:bg-rb-card">{cols.map(([h, f]) => <td key={h} className="whitespace-nowrap px-3 py-2.5">{f(r)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default function Reports() {
  const { kind } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [betTab, setBetTab] = useState("all");

  useEffect(() => {
    setData(null);
    const url = kind === "bets" ? `/bets?status=${betTab}` : `/reports/${kind}`;
    api.get(url).then((r) => setData(r.data)).catch(() => setData([]));
  }, [kind, betTab, user?.balance]);

  const rows = Array.isArray(data) ? data : data?.rows || [];
  return (
    <div>
      <PageTitle>{TITLES[kind] || "Report"}</PageTitle>
      {kind === "bets" && (
        <div className="mb-3 flex gap-2">
          {["all", "open", "settled"].map((t) => (
            <button key={t} data-testid={`bets-tab-${t}`} onClick={() => setBetTab(t)} className={`rounded-sm px-3 py-1.5 text-xs font-semibold uppercase ${betTab === t ? "bg-rb-gold text-rb-bg" : "border border-rb-line text-rb-muted"}`}>{t}</button>
          ))}
        </div>
      )}
      {data?.total !== undefined && (
        <div className="mb-3 rounded-md border border-rb-line bg-rb-panel p-4" data-testid="report-total">
          <p className="text-[10px] uppercase tracking-wider text-rb-muted">{kind === "pl" ? "Net profit / loss" : "Total turnover"}</p>
          <p className="font-mono text-2xl font-bold">{kind === "pl" ? money(data.total) : inr(data.total)}</p>
        </div>
      )}
      {kind === "deposit-turnover" && data && !Array.isArray(data) && (
        <div className="mb-3 rounded-md border border-rb-line bg-rb-panel p-4" data-testid="deposit-turnover-summary">
          <div className="flex justify-between text-xs text-rb-muted"><span>Wagered {inr(data.turnover_done)}</span><span>Required {inr(data.turnover_required)}</span></div>
          <Progress className="mt-2 h-2" value={data.turnover_required ? Math.min(100, (data.turnover_done / data.turnover_required) * 100) : 100} />
          <p className="mt-2 text-xs text-rb-muted">Cashable balance: <b className="font-mono text-[#3FB950]">{inr(data.cashable)}</b>. Each deposit needs 1x turnover; bonus needs 3x.</p>
        </div>
      )}
      {data === null ? <p className="text-sm text-rb-muted">Loading…</p> : <Table cols={COLS[kind] || []} rows={rows} testid={`report-table-${kind}`} />}
    </div>
  );
}
