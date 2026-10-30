import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { inputCls } from "@/pages/auth/AuthShell";

export const btn = {
  ok: "rounded-sm bg-[#2EA043] px-2.5 py-1 text-[11px] font-bold uppercase text-white hover:brightness-110 disabled:opacity-40 transition",
  bad: "rounded-sm bg-[#F85149]/90 px-2.5 py-1 text-[11px] font-bold uppercase text-white hover:brightness-110 disabled:opacity-40 transition",
  ghost: "rounded-sm border border-rb-line px-2.5 py-1 text-[11px] font-semibold hover:border-rb-gold disabled:opacity-40 transition-colors",
};

export function StatusTabs({ value, onChange, options = ["pending", "approved", "rejected", "all"] }) {
  return (
    <div className="mb-3 flex gap-2" data-testid="admin-status-tabs">
      {options.map((o) => (
        <button key={o} data-testid={`admin-status-tab-${o}`} onClick={() => onChange(o)}
          className={`rounded-sm px-3 py-1.5 text-xs font-semibold uppercase ${value === o ? "bg-rb-gold text-rb-bg" : "border border-rb-line text-rb-muted"}`}>{o}</button>
      ))}
    </div>
  );
}

export function InputDialog({ open, title, label, placeholder, confirm, tone = "bad", required = true, onClose, onSubmit }) {
  const [val, setVal] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault();
    setBusy(true);
    const ok = await onSubmit(val);
    setBusy(false);
    if (ok) { setVal(""); onClose(); }
  };
  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="bg-rb-panel border-rb-line" data-testid="admin-input-dialog">
        <DialogHeader><DialogTitle className="font-display text-2xl uppercase">{title}</DialogTitle></DialogHeader>
        <form onSubmit={go} className="space-y-3">
          <label className="block text-[10px] font-semibold uppercase tracking-wider text-rb-muted">{label}</label>
          <input data-testid="admin-dialog-input" className={inputCls} value={val} onChange={(e) => setVal(e.target.value)} placeholder={placeholder} required={required} minLength={required ? 3 : 0} />
          <button data-testid="admin-dialog-confirm-button" disabled={busy} className={`${btn[tone]} flex w-full items-center justify-center gap-2 py-2.5 text-sm`}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} {confirm}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
