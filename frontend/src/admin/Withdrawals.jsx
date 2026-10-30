import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, fmtDate, inr } from "@/lib/api";
import { useAdmin } from "@/admin/AdminContext";
import { PageTitle } from "@/components/common";
import { StatusPill, Table } from "@/pages/Reports";
import { btn, InputDialog, StatusTabs } from "@/admin/ui";

const AccountCell = ({ a, method }) => method === "bank"
  ? <div className="leading-tight"><p className="font-semibold">{a.holder_name}</p><p className="font-mono text-[11px] text-rb-muted">{a.bank_name} · {a.account_number} · {a.ifsc}</p></div>
  : <div className="leading-tight"><p className="font-semibold">{a.network}</p><p className="max-w-[220px] truncate font-mono text-[11px] text-rb-muted">{a.address}</p></div>;

export default function Withdrawals() {
  const { tick, can } = useAdmin();
  const [status, setStatus] = useState("pending");
  const [rows, setRows] = useState([]);
  const [paying, setPaying] = useState(null);
  const [refunding, setRefunding] = useState(null);
  const finance = can("super_admin", "finance_manager");

  const load = useCallback(() => api.get(`/admin/withdrawals?status=${status}`).then((r) => setRows(r.data)), [status]);
  useEffect(() => { load(); }, [load, tick]);

  const act = (kind, target) => async (val) => {
    try {
      await api.post(`/admin/withdrawals/${target.id}/${kind}`, kind === "approve" ? { payout_ref: val } : { reason: val });
      toast.success(kind === "approve" ? "Marked as paid" : `Refunded ${inr(target.amount)} to ${target.username}`);
      load();
      return true;
    } catch (e) { toast.error(errMsg(e)); return false; }
  };

  const cols = [
    ["Date", (r) => fmtDate(r.created_at)], ["User", (r) => <b>{r.username}</b>], ["Method", (r) => r.method.toUpperCase()],
    ["Amount", (r) => <span className="font-mono font-bold">{inr(r.amount)}</span>], ["Payout to", (r) => <AccountCell a={r.account} method={r.method} />],
    ["Cashable now", (r) => <span className="font-mono">{inr(r.user_wallet?.cashable)}</span>],
    ["Turnover", (r) => (
      <span className={`flex items-center gap-1 ${r.turnover_met ? "text-[#3FB950]" : "text-[#D29922]"}`} data-testid={`admin-turnover-${r.id}`}>
        {r.turnover_met ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
        <span className="font-mono">{inr(r.user_wallet?.turnover_done)} / {inr(r.user_wallet?.turnover_required)}</span>
      </span>
    )],
    ["Status", (r) => <StatusPill s={r.status === "approved" ? "approved" : r.status} />],
    ["Action", (r) => r.status === "pending" ? (
      <div className="flex gap-1.5">
        <button data-testid={`admin-approve-withdrawal-${r.id}`} disabled={!finance} onClick={() => setPaying(r)} className={btn.ok}>Mark paid</button>
        <button data-testid={`admin-reject-withdrawal-${r.id}`} disabled={!finance} onClick={() => setRefunding(r)} className={btn.bad}>Refund</button>
      </div>
    ) : <span className="text-[11px] text-rb-muted">{r.reviewed_by} {r.payout_ref && `· ${r.payout_ref}`} {r.reason && `· ${r.reason}`}</span>],
  ];

  return (
    <div>
      <PageTitle sub="Amounts are already held from user balance. Refund releases it back.">Withdrawal Queue</PageTitle>
      <StatusTabs value={status} onChange={setStatus} />
      <Table cols={cols} rows={rows} testid="admin-withdrawals-table" />
      <InputDialog open={!!paying} onClose={() => setPaying(null)} title={`Pay ${inr(paying?.amount)}`} label="Payout reference (UTR / tx hash, optional)"
        placeholder="e.g. 412345678901" confirm="Mark as paid" tone="ok" required={false} onSubmit={paying ? act("approve", paying) : null} />
      <InputDialog open={!!refunding} onClose={() => setRefunding(null)} title={`Refund ${inr(refunding?.amount)}`} label="Reason (shown to user)"
        placeholder="e.g. Bank details mismatch" confirm="Reject & refund" onSubmit={refunding ? act("reject", refunding) : null} />
    </div>
  );
}
