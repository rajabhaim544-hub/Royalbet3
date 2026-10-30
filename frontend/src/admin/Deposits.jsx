import { useCallback, useEffect, useState } from "react";
import { Eye } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg, fmtDate, inr } from "@/lib/api";
import { useAdmin } from "@/admin/AdminContext";
import { PageTitle } from "@/components/common";
import { StatusPill, Table } from "@/pages/Reports";
import { btn, InputDialog, StatusTabs } from "@/admin/ui";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

function ReceiptDialog({ dep, onClose }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!dep) return;
    let u;
    api.get(`/admin/deposits/${dep.id}/receipt`, { responseType: "blob" })
      .then((r) => { u = URL.createObjectURL(r.data); setUrl(u); })
      .catch(() => toast.error("Could not load receipt"));
    return () => { if (u) URL.revokeObjectURL(u); setUrl(null); };
  }, [dep]);
  return (
    <Dialog open={!!dep} onOpenChange={onClose}>
      <DialogContent className="max-w-lg bg-rb-panel border-rb-line" data-testid="admin-receipt-dialog">
        <DialogHeader><DialogTitle className="font-display text-2xl uppercase">Receipt · {dep?.username}</DialogTitle></DialogHeader>
        <p className="text-xs text-rb-muted">{inr(dep?.amount)} · Ref <span className="font-mono">{dep?.reference}</span></p>
        {url ? <img src={url} alt="Deposit receipt" className="max-h-[65vh] w-full rounded-sm object-contain" data-testid="admin-receipt-image" /> : <p className="py-10 text-center text-sm text-rb-muted">Loading…</p>}
      </DialogContent>
    </Dialog>
  );
}

export default function Deposits() {
  const { tick, can } = useAdmin();
  const [status, setStatus] = useState("pending");
  const [rows, setRows] = useState([]);
  const [receipt, setReceipt] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const finance = can("super_admin", "finance_manager");

  const load = useCallback(() => api.get(`/admin/deposits?status=${status}`).then((r) => setRows(r.data)), [status]);
  useEffect(() => { load(); }, [load, tick]);

  const approve = async (d) => {
    try {
      const { data } = await api.post(`/admin/deposits/${d.id}/approve`);
      toast.success(`Credited ${inr(data.credited)}${data.bonus ? ` + bonus ${inr(data.bonus)}` : ""} to ${d.username}`);
      load();
    } catch (e) { toast.error(errMsg(e)); }
  };
  const reject = async (reason) => {
    try {
      await api.post(`/admin/deposits/${rejecting.id}/reject`, { reason });
      toast.success("Deposit rejected");
      load();
      return true;
    } catch (e) { toast.error(errMsg(e)); return false; }
  };

  const cols = [
    ["Date", (r) => fmtDate(r.created_at)], ["User", (r) => <b>{r.username}</b>],
    ["Method", (r) => r.method.replace("_", " ").toUpperCase()], ["Amount", (r) => <span className="font-mono font-bold">{inr(r.amount)}</span>],
    ["UTR / Hash", (r) => <span className="font-mono">{r.reference || "-"}</span>], ["Bonus", (r) => r.bonus_type],
    ["Receipt", (r) => r.has_receipt ? <button data-testid={`admin-view-receipt-${r.id}`} onClick={() => setReceipt(r)} className={`${btn.ghost} flex items-center gap-1`}><Eye className="h-3.5 w-3.5" /> View</button> : <span className="text-rb-muted">—</span>],
    ["Status", (r) => <StatusPill s={r.status} />],
    ["Action", (r) => r.status === "pending" ? (
      <div className="flex gap-1.5">
        <button data-testid={`admin-approve-deposit-${r.id}`} disabled={!finance} onClick={() => approve(r)} className={btn.ok}>Approve</button>
        <button data-testid={`admin-reject-deposit-${r.id}`} disabled={!finance} onClick={() => setRejecting(r)} className={btn.bad}>Reject</button>
      </div>
    ) : <span className="text-[11px] text-rb-muted">{r.reviewed_by} {r.reason && `· ${r.reason}`}</span>],
  ];

  return (
    <div>
      <PageTitle sub={finance ? "Approve to credit wallet instantly" : "Read-only for your role"}>Deposit Requests</PageTitle>
      <StatusTabs value={status} onChange={setStatus} />
      <Table cols={cols} rows={rows} testid="admin-deposits-table" />
      <ReceiptDialog dep={receipt} onClose={() => setReceipt(null)} />
      <InputDialog open={!!rejecting} onClose={() => setRejecting(null)} title={`Reject ${inr(rejecting?.amount)}`} label="Rejection reason (shown to user)"
        placeholder="e.g. UTR not found in bank statement" confirm="Reject deposit" onSubmit={reject} />
    </div>
  );
}
