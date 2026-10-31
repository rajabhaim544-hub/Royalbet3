import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { api, errMsg, fmtDate, inr } from "@/lib/api";
import { useAdmin } from "@/admin/AdminContext";
import { PageTitle, Empty } from "@/components/common";
import { btn, InputDialog, StatusTabs } from "@/admin/ui";
import { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";
import ScoreEditor from "@/admin/ScoreEditor";

const NAMES = ["6 Over Runs", "10 Over Runs", "15 Over Runs", "20 Over Runs", "Fall of 1st Wkt", "Over 7 Runs", "Over 12 Runs", "Over 18 Runs"];
const EMPTY = { match_id: "", name: "", kind: "session", line_no: "", line_yes: "", rate_no: 100, rate_yes: 100 };
const num = "w-16 rounded-sm border border-rb-line bg-rb-bg px-2 py-1 font-mono text-xs outline-none focus:border-rb-gold";

function FancyRow({ f, onChange, onSettle, onVoid }) {
  const [v, setV] = useState({ line_no: f.line_no, line_yes: f.line_yes, rate_no: f.rate_no, rate_yes: f.rate_yes });
  useEffect(() => setV({ line_no: f.line_no, line_yes: f.line_yes, rate_no: f.rate_no, rate_yes: f.rate_yes }), [f.line_no, f.line_yes, f.rate_no, f.rate_yes]);
  const shift = (d) => onChange(f, { line_no: f.line_no + d, line_yes: f.line_yes + d });
  return (
    <div className="rounded-md border border-rb-line bg-rb-panel p-3" data-testid={`admin-fancy-row-${f.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-wider text-rb-muted">{f.match_name} · {f.kind}</p>
          <p className="font-semibold">{f.name}</p>
        </div>
        <span className={`rounded-sm px-1.5 py-0.5 text-[10px] font-bold uppercase ${f.status === "open" ? "bg-[#2EA043]/15 text-[#3FB950]" : "bg-[#D29922]/15 text-[#D29922]"}`}>{f.status}</span>
        <span className="text-[11px] text-rb-muted">{f.open_bets} bets · {inr(f.total_stake)}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2 text-[10px] uppercase text-rb-muted">
        {[["line_no", "No line"], ["rate_no", "No rate"], ["line_yes", "Yes line"], ["rate_yes", "Yes rate"]].map(([k, l]) => (
          <label key={k} className="flex flex-col gap-1">{l}
            <input data-testid={`admin-fancy-${k}-${f.id}`} type="number" className={num} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </label>
        ))}
        <button data-testid={`admin-fancy-update-${f.id}`} onClick={() => onChange(f, Object.fromEntries(Object.entries(v).map(([k, x]) => [k, Number(x)])))} className={btn.ghost}>Update</button>
        <button data-testid={`admin-fancy-minus-${f.id}`} onClick={() => shift(-1)} className={btn.ghost}><Minus className="h-3.5 w-3.5" /></button>
        <button data-testid={`admin-fancy-plus-${f.id}`} onClick={() => shift(1)} className={btn.ghost}><Plus className="h-3.5 w-3.5" /></button>
        <button data-testid={`admin-fancy-suspend-${f.id}`} onClick={() => onChange(f, { status: f.status === "open" ? "suspended" : "open" })} className={btn.ghost}>
          {f.status === "open" ? "Suspend" : "Open"}
        </button>
        <button data-testid={`admin-fancy-settle-${f.id}`} onClick={() => onSettle(f)} className={btn.ok}>Settle</button>
        <button data-testid={`admin-fancy-void-${f.id}`} onClick={() => onVoid(f)} className={btn.bad}>Void</button>
      </div>
    </div>
  );
}

export default function Fancy() {
  const { tick } = useAdmin();
  const [tab, setTab] = useState("active");
  const [rows, setRows] = useState([]);
  const [cricket, setCricket] = useState([]);
  const [f, setF] = useState(EMPTY);
  const [settling, setSettling] = useState(null);

  const load = useCallback(() => api.get(`/admin/fancy?status=${tab}`).then((r) => setRows(r.data)), [tab]);
  useEffect(() => { load(); }, [load, tick]);
  useEffect(() => { api.get("/odds").then((r) => setCricket(r.data.matches.filter((m) => m.sport === "cricket"))); }, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post("/admin/fancy", { ...f, line_no: Number(f.line_no), line_yes: Number(f.line_yes), rate_no: Number(f.rate_no), rate_yes: Number(f.rate_yes) });
      toast.success("Fancy market is live");
      setF({ ...EMPTY, match_id: f.match_id });
      load();
    } catch (err) { toast.error(errMsg(err)); }
  };
  const change = async (row, patch) => {
    try { await api.patch(`/admin/fancy/${row.id}`, patch); load(); } catch (e) { toast.error(errMsg(e)); }
  };
  const settle = async (val) => {
    if (val === "" || isNaN(Number(val))) { toast.error("Enter actual runs as a number"); return false; }
    try {
      const { data } = await api.post(`/admin/fancy/${settling.id}/settle`, { result: Number(val) });
      toast.success(`Settled ${data.settled_bets} bets`);
      load();
      return true;
    } catch (e) { toast.error(errMsg(e)); return false; }
  };
  const voidIt = async (row) => {
    if (!window.confirm(`Void "${row.name}" and refund all bets?`)) return;
    try { await api.post(`/admin/fancy/${row.id}/settle`, { void: true }); toast.success("Voided & refunded"); load(); } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div>
      <PageTitle sub="Session & over-by-over markets for live cricket. Yes wins if runs ≥ Yes line, No wins if runs < No line.">Fancy Markets</PageTitle>
      <ScoreEditor cricket={cricket} />
      <form onSubmit={create} className="mb-4 grid gap-3 rounded-md border border-rb-line bg-rb-panel p-4 sm:grid-cols-4 sm:items-end" data-testid="admin-fancy-form">
        <div className="sm:col-span-2">
          <Field label="Cricket match">
            <select data-testid="admin-fancy-match-select" className={inputCls} value={f.match_id} onChange={(e) => setF({ ...f, match_id: e.target.value })} required>
              <option value="">Select match…</option>
              {cricket.map((m) => <option key={m.id} value={m.id}>{m.in_play ? "● " : ""}{m.name} — {m.league}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Market name">
          <input data-testid="admin-fancy-name-input" list="fancy-names" className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          <datalist id="fancy-names">{NAMES.map((n) => <option key={n} value={n} />)}</datalist>
        </Field>
        <Field label="Type">
          <select data-testid="admin-fancy-kind-select" className={inputCls} value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>
            <option value="session">Session</option><option value="over">Over-by-over</option>
          </select>
        </Field>
        {[["line_no", "No line"], ["rate_no", "No rate"], ["line_yes", "Yes line"], ["rate_yes", "Yes rate"]].map(([k, l]) => (
          <Field key={k} label={l}>
            <input data-testid={`admin-fancy-new-${k}`} type="number" className={`${inputCls} font-mono`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} required />
          </Field>
        ))}
        <button data-testid="admin-fancy-create-button" className={`${goldBtn} sm:col-span-4`}>Publish fancy market</button>
      </form>
      <StatusTabs value={tab} onChange={setTab} options={["active", "settled"]} />
      {!rows.length && <Empty text={tab === "active" ? "No active fancy markets." : "Nothing settled yet."} />}
      <div className="space-y-2">
        {tab === "active"
          ? rows.map((r) => <FancyRow key={r.id} f={r} onChange={change} onSettle={setSettling} onVoid={voidIt} />)
          : rows.map((r) => (
            <div key={r.id} className="flex flex-wrap justify-between gap-2 rounded-md border border-rb-line bg-rb-panel p-3 text-sm">
              <span><b>{r.name}</b> <span className="text-rb-muted">· {r.match_name}</span></span>
              <span className="font-mono">No {r.line_no} / Yes {r.line_yes} → <b className="text-rb-gold">{r.result}</b> <span className="text-rb-muted">{fmtDate(r.settled_at)}</span></span>
            </div>
          ))}
      </div>
      <InputDialog open={!!settling} onClose={() => setSettling(null)} title={`Settle · ${settling?.name}`} label="Actual runs scored"
        placeholder="e.g. 52" confirm="Settle bets" tone="ok" required={false} onSubmit={settle} />
    </div>
  );
}
