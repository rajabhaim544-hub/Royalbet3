import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { api, errMsg, inr } from "@/lib/api";
import { useAdmin } from "@/admin/AdminContext";
import { PageTitle, Empty } from "@/components/common";
import { btn } from "@/admin/ui";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

function SettleDialog({ market, onClose, onDone }) {
  const [winner, setWinner] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (isVoid) => {
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/markets/${market.id}/settle`, isVoid ? { void: true } : { winner });
      toast.success(`Settled ${data.settled_bets} bets`);
      onDone();
      onClose();
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };
  return (
    <Dialog open={!!market} onOpenChange={onClose}>
      <DialogContent className="bg-rb-panel border-rb-line" data-testid="admin-settle-dialog">
        <DialogHeader><DialogTitle className="font-display text-2xl uppercase">Settle · {market?.name}</DialogTitle></DialogHeader>
        <p className="text-xs text-rb-muted">Pick the winning selection. All open bets will be paid / closed and wallets updated instantly.</p>
        <div className="space-y-2">
          {(market?.runners || []).map((r) => (
            <label key={r} className={`flex cursor-pointer items-center gap-3 rounded-sm border p-3 text-sm ${winner === r ? "border-rb-gold bg-rb-gold/5" : "border-rb-line"}`}>
              <input type="radio" name="winner" data-testid={`admin-settle-winner-${r.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`} checked={winner === r} onChange={() => setWinner(r)} className="accent-[#E5B842]" /> {r}
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button data-testid="admin-settle-confirm-button" disabled={!winner || busy} onClick={() => go(false)} className={`${btn.ok} flex items-center justify-center gap-2 py-2.5 text-sm`}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Settle</button>
          <button data-testid="admin-settle-void-button" disabled={busy} onClick={() => go(true)} className={`${btn.ghost} py-2.5 text-sm`}>Void & refund all</button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AutoSettleBox({ onDone }) {
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get("/admin/dashboard").then((r) => setS(r.data.autosettle)); }, []);
  const run = async () => {
    setBusy(true);
    try {
      const { data } = await api.post("/admin/autosettle/run");
      setS(data);
      toast.success(`Auto-settle checked results: ${data.settled} market(s) settled`);
      onDone();
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };
  return (
    <div className="rounded-md border border-rb-line bg-rb-panel px-3 py-2 text-right text-[11px] text-rb-muted" data-testid="admin-autosettle-box">
      <p className="font-semibold text-white">Auto-settle: Cricket & Football</p>
      <p>Last run {s?.last_run ? new Date(s.last_run).toLocaleTimeString() : "—"} · {s?.total_settled ?? 0} settled · {s?.waiting ?? 0} waiting</p>
      {s?.error && <p className="text-[#F85149]">{s.error}</p>}
      <button data-testid="admin-autosettle-run-button" disabled={busy} onClick={run} className={`${btn.ghost} mt-1`}>{busy ? "Checking…" : "Check results now"}</button>
    </div>
  );
}

export default function Markets() {
  const { tick } = useAdmin();
  const [rows, setRows] = useState(null);
  const [settling, setSettling] = useState(null);
  const load = useCallback(() => api.get("/admin/markets").then((r) => setRows(r.data)), []);
  useEffect(() => { load(); }, [load, tick]);

  const suspend = async (m) => {
    try { const { data } = await api.post(`/admin/markets/${m.id}/suspend`); toast.success(`Market ${data.status}`); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageTitle sub="Markets with open user bets" right={<AutoSettleBox onDone={load} />}>Bet Settlement</PageTitle>
      {rows && !rows.length && <Empty text="No open bets to settle." />}
      <div className="grid gap-3 lg:grid-cols-2">
        {(rows || []).map((m) => (
          <div key={m.id} className="rounded-md border border-rb-line bg-rb-panel p-4" data-testid={`admin-market-${m.id}`}>
            <div className="flex items-start justify-between gap-2">
              <div><p className="text-[10px] uppercase tracking-wider text-rb-muted">{m.league} · {m.sport}</p><p className="font-semibold">{m.name}</p></div>
              <span className="rounded-sm bg-rb-line px-1.5 py-0.5 text-[10px] font-bold uppercase">{m.live_status}</span>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div><p className="text-rb-muted">Open bets</p><p className="font-mono font-bold">{m.open_bets}</p></div>
              <div><p className="text-rb-muted">Stake</p><p className="font-mono font-bold">{inr(m.total_stake)}</p></div>
              <div><p className="text-rb-muted">Liability held</p><p className="font-mono font-bold">{inr(m.total_liability)}</p></div>
            </div>
            <div className="mt-3 flex gap-2">
              <button data-testid={`admin-settle-market-${m.id}`} onClick={() => setSettling(m)} className={btn.ok}>Settle result</button>
              {m.live_status !== "closed" && <button data-testid={`admin-suspend-market-${m.id}`} onClick={() => suspend(m)} className={btn.ghost}>{m.live_status === "open" ? "Suspend" : "Re-open"}</button>}
            </div>
          </div>
        ))}
      </div>
      <SettleDialog market={settling} onClose={() => setSettling(null)} onDone={load} />
    </div>
  );
}
