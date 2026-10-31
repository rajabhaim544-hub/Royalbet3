import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Wallet, Users, ArrowDownToLine, ArrowUpFromLine, Activity, AlertTriangle, Radio } from "lucide-react";
import { api, inr } from "@/lib/api";
import { useAdmin } from "@/admin/AdminContext";
import { PageTitle } from "@/components/common";

const Card = ({ label, value, sub, icon: Icon, testid, accent = "text-white" }) => (
  <div className="rise rounded-md border border-rb-line bg-rb-panel p-4" data-testid={testid}>
    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-rb-muted">{label}<Icon className="h-4 w-4" /></div>
    <p className={`mt-2 font-mono text-2xl font-bold ${accent}`}>{value}</p>
    {sub && <p className="mt-1 text-[11px] text-rb-muted">{sub}</p>}
  </div>
);

export default function Overview() {
  const { tick } = useAdmin();
  const [d, setD] = useState(null);
  useEffect(() => { api.get("/admin/dashboard").then((r) => setD(r.data)); }, [tick]);
  if (!d) return <p className="text-sm text-rb-muted">Loading…</p>;

  return (
    <div>
      <PageTitle sub="Live platform snapshot (real accounts only)">Master Overview</PageTitle>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card testid="admin-stat-platform-balance" label="Platform balance" value={inr(d.platform_balance)} sub={`Exposure ${inr(d.platform_exposure)}`} icon={Wallet} accent="text-rb-gold" />
        <Card testid="admin-stat-users" label="Users" value={d.total_users} sub={`${d.active_users_24h} active 24h · ${d.new_users_today} new today`} icon={Users} />
        <Card testid="admin-stat-deposits-today" label="Deposits today" value={inr(d.deposits_today)} sub={`${d.deposits_today_count} approved`} icon={ArrowDownToLine} accent="text-[#3FB950]" />
        <Card testid="admin-stat-withdrawals-today" label="Withdrawals today" value={inr(d.withdrawals_today)} sub={`${d.withdrawals_today_count} paid`} icon={ArrowUpFromLine} accent="text-[#F85149]" />
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Link to="/admin/deposits" data-testid="admin-stat-pending-deposits" className="rounded-md border border-[#D29922]/50 bg-[#D29922]/5 p-4 hover:bg-[#D29922]/10 transition-colors">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#D29922]"><AlertTriangle className="h-4 w-4" /> Pending deposits</p>
          <p className="mt-1 font-mono text-3xl font-bold">{d.pending_deposits}</p>
        </Link>
        <Link to="/admin/withdrawals" data-testid="admin-stat-pending-withdrawals" className="rounded-md border border-[#D29922]/50 bg-[#D29922]/5 p-4 hover:bg-[#D29922]/10 transition-colors">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-[#D29922]"><AlertTriangle className="h-4 w-4" /> Pending withdrawals</p>
          <p className="mt-1 font-mono text-3xl font-bold">{d.pending_withdrawals}</p>
        </Link>
        <div className="rounded-md border border-rb-line bg-rb-panel p-4" data-testid="admin-stat-odds-feed">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-rb-muted"><Radio className="h-4 w-4" /> Odds feed</p>
          <p className="mt-1 text-lg font-bold">{d.odds_source === "live_api" ? "Live odds API" : "Simulated (no API key)"}</p>
          <p className="text-[11px] text-rb-muted">{d.odds_requests_remaining ? `${d.odds_requests_remaining} API credits left` : ""} {d.odds_error ? `Error: ${d.odds_error}` : ""}</p>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-rb-muted"><Activity className="h-3.5 w-3.5" /> {d.open_bets} open bets</p>
          <p className={`mt-1 text-[11px] ${d.otp_mode === "live" ? "text-[#3FB950]" : "text-[#D29922]"}`} data-testid="admin-stat-otp-mode">
            OTP: {d.otp_mode === "live" ? "Live (Twilio)" : "Test mode"} {d.otp_error ? `— Twilio error: ${d.otp_error}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
