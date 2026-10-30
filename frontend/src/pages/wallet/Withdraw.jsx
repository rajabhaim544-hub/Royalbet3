import { useCallback, useEffect, useState } from "react";
import { Landmark, Bitcoin, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api, errMsg, inr } from "@/lib/api";
import { PageTitle } from "@/components/common";
import { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";

const EMPTY = { holder_name: "", bank_name: "", account_number: "", ifsc: "", network: "USDT (TRC20)", address: "" };

function AddAccount({ type, open, onClose, onAdded }) {
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/wallet/accounts", { type, ...f });
      toast.success("Account linked");
      setF(EMPTY);
      onAdded();
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy(false);
  };
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-rb-panel border-rb-line" data-testid="add-account-dialog">
        <DialogHeader><DialogTitle className="font-display text-2xl uppercase">Add {type === "bank" ? "bank account" : "crypto wallet"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-3">
          {type === "bank" ? (
            <>
              <Field label="Account holder name"><input data-testid="add-account-holder-input" className={inputCls} value={f.holder_name} onChange={set("holder_name")} required /></Field>
              <Field label="Bank name"><input data-testid="add-account-bank-input" className={inputCls} value={f.bank_name} onChange={set("bank_name")} required /></Field>
              <Field label="Account number"><input data-testid="add-account-number-input" className={`${inputCls} font-mono`} value={f.account_number} onChange={set("account_number")} required /></Field>
              <Field label="IFSC"><input data-testid="add-account-ifsc-input" className={`${inputCls} font-mono uppercase`} value={f.ifsc} onChange={set("ifsc")} maxLength={11} required /></Field>
            </>
          ) : (
            <>
              <Field label="Network">
                <select data-testid="add-account-network-select" className={inputCls} value={f.network} onChange={set("network")}>
                  <option>USDT (TRC20)</option><option>USDT (ERC20)</option><option>USDT (BEP20)</option><option>BTC</option>
                </select>
              </Field>
              <Field label="Wallet address"><input data-testid="add-account-address-input" className={`${inputCls} font-mono`} value={f.address} onChange={set("address")} required /></Field>
            </>
          )}
          <button data-testid="add-account-save-button" disabled={busy} className={goldBtn}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Save</button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Withdraw() {
  const { user, config, refresh } = useAuth();
  const nav = useNavigate();
  const [type, setType] = useState("bank");
  const [accounts, setAccounts] = useState([]);
  const [selected, setSelected] = useState("");
  const [amount, setAmount] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get("/wallet/accounts").then((r) => setAccounts(r.data)), []);
  useEffect(() => { load(); refresh(); }, [load, refresh]);

  const list = accounts.filter((a) => a.type === type);
  const remaining = Math.max(0, user.turnover_required - user.turnover_done);
  const pct = user.turnover_required ? Math.min(100, (user.turnover_done / user.turnover_required) * 100) : 100;

  const remove = async (id) => {
    await api.delete(`/wallet/accounts/${id}`);
    if (selected === id) setSelected("");
    load();
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/wallet/withdraw", { account_id: selected, amount: Number(amount) });
      toast.success("Withdrawal requested. Amount is on hold until processed.");
      refresh();
      nav("/reports/withdrawals");
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle sub={`Minimum withdrawal ₹${config?.min_withdraw ?? 500}`}>Withdraw</PageTitle>
      <div className="grid grid-cols-2 gap-3 rounded-md border border-rb-line bg-rb-panel p-4">
        <div><p className="text-[10px] uppercase tracking-wider text-rb-muted">Balance</p><p className="font-mono text-xl font-bold">{inr(user.balance)}</p></div>
        <div><p className="text-[10px] uppercase tracking-wider text-rb-muted">Cashable now</p><p className="font-mono text-xl font-bold text-[#3FB950]" data-testid="withdraw-cashable-amount">{inr(user.cashable)}</p></div>
        <div className="col-span-2">
          <div className="mb-1 flex justify-between text-[11px] text-rb-muted"><span>Turnover {inr(user.turnover_done)} / {inr(user.turnover_required)}</span><span>{remaining ? `${inr(remaining)} left` : "Completed"}</span></div>
          <Progress value={pct} className="h-1.5" data-testid="withdraw-turnover-progress" />
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {[["bank", "Bank", Landmark], ["crypto", "Crypto", Bitcoin]].map(([k, l, Icon]) => (
          <button key={k} data-testid={`withdraw-type-${k}`} onClick={() => { setType(k); setSelected(""); }}
            className={`flex items-center justify-center gap-2 rounded-sm border py-3 text-sm font-semibold transition-colors ${type === k ? "border-rb-gold bg-rb-gold/10 text-rb-gold" : "border-rb-line bg-rb-panel text-rb-muted"}`}>
            <Icon className="h-4 w-4" /> {l}
          </button>
        ))}
      </div>
      <div className="mt-4 rounded-md border border-rb-line bg-rb-panel p-4">
        <div className="mb-3 flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-rb-muted">Linked {type === "bank" ? "bank accounts" : "wallets"}</p>
          <button data-testid="withdraw-add-account-button" onClick={() => setAdding(true)} className="flex items-center gap-1 text-xs font-semibold text-rb-gold hover:underline"><Plus className="h-4 w-4" /> Add</button>
        </div>
        {!list.length && <p className="text-sm text-rb-muted" data-testid="withdraw-no-accounts">No account linked yet.</p>}
        <div className="space-y-2">
          {list.map((a) => (
            <label key={a.id} data-testid={`withdraw-account-${a.id}`} className={`flex cursor-pointer items-center gap-3 rounded-sm border p-3 transition-colors ${selected === a.id ? "border-rb-gold bg-rb-gold/5" : "border-rb-line"}`}>
              <input type="radio" name="acc" checked={selected === a.id} onChange={() => setSelected(a.id)} className="accent-[#E5B842]" />
              <div className="min-w-0 flex-1 text-sm">
                {a.type === "bank" ? (
                  <><p className="font-semibold">{a.holder_name} · {a.bank_name}</p><p className="font-mono text-xs text-rb-muted">XXXX{a.account_number.slice(-4)} · {a.ifsc}</p></>
                ) : (
                  <><p className="font-semibold">{a.network}</p><p className="truncate font-mono text-xs text-rb-muted">{a.address}</p></>
                )}
              </div>
              <button type="button" data-testid={`withdraw-remove-account-${a.id}`} onClick={() => remove(a.id)} className="text-rb-muted hover:text-[#F85149]"><Trash2 className="h-4 w-4" /></button>
            </label>
          ))}
        </div>
      </div>
      <form onSubmit={submit} className="mt-4 space-y-3 rounded-md border border-rb-line bg-rb-panel p-4" data-testid="withdraw-form">
        <Field label="Amount (₹)">
          <input data-testid="withdraw-amount-input" type="number" className={`${inputCls} font-mono`} value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </Field>
        <button data-testid="withdraw-submit-button" disabled={busy || !selected} className={goldBtn}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Request withdrawal</button>
      </form>
      <AddAccount type={type} open={adding} onClose={() => setAdding(false)} onAdded={load} />
    </div>
  );
}
