import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { btn } from "@/admin/ui";
import { inputCls } from "@/pages/auth/AuthShell";
import { fromBalls, toBalls } from "@/components/betting/Scorecard";

const num = "w-16 rounded-sm border border-rb-line bg-rb-bg px-2 py-1 font-mono text-xs outline-none focus:border-rb-gold";
const BALLS = [["0", 0, 1, false], ["1", 1, 1, false], ["2", 2, 1, false], ["3", 3, 1, false], ["4", 4, 1, false], ["6", 6, 1, false], ["W", 0, 1, true], ["Wd", 1, 0, false], ["Nb", 1, 0, false]];

const blank = (m) => ({
  innings: m.runners.filter((r) => !/draw/i.test(r.name)).slice(0, 2).map((r) => ({ team: r.name, runs: 0, wickets: 0, overs: 0 })),
  batting: m.runners[0]?.name, target: "", note: "",
});

export default function ScoreEditor({ cricket }) {
  const [mid, setMid] = useState("");
  const [c, setC] = useState(null);
  const [source, setSource] = useState(null);
  const match = cricket.find((m) => m.id === mid);

  useEffect(() => {
    if (!match) return setC(null);
    api.get(`/admin/scores/${mid}`).then((r) => {
      const card = r.data.card;
      setSource(card?.source || null);
      setC(card ? { innings: card.innings.map((i) => ({ team: i.team, runs: i.runs ?? 0, wickets: i.wickets ?? 0, overs: i.overs ?? 0 })),
        batting: card.batting || card.innings[0]?.team, target: card.target || "", note: card.note || "" } : blank(match));
    });
  }, [mid]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (next = c) => {
    try {
      await api.put(`/admin/scores/${mid}`, { ...next, target: next.target ? Number(next.target) : null,
        innings: next.innings.map((i) => ({ team: i.team, runs: Number(i.runs), wickets: Number(i.wickets), overs: Number(i.overs) })) });
      setSource("admin");
      return true;
    } catch (e) { toast.error(errMsg(e)); return false; }
  };
  const ball = async ([label, runs, legal, wicket]) => {
    const next = { ...c, innings: c.innings.map((i) => i.team !== c.batting ? i : {
      ...i, runs: Number(i.runs) + runs, wickets: Math.min(10, Number(i.wickets) + (wicket ? 1 : 0)),
      overs: fromBalls(toBalls(Number(i.overs)) + legal) }) };
    setC(next);
    if (await save(next)) toast.success(`Ball: ${label}`, { duration: 800 });
  };
  const toAuto = async () => {
    try { await api.delete(`/admin/scores/${mid}`); setSource(null); setC(blank(match)); toast.success("Back to auto feed"); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const setInn = (idx, k) => (e) => setC({ ...c, innings: c.innings.map((i, j) => (j === idx ? { ...i, [k]: e.target.value } : i)) });

  return (
    <div className="mb-4 rounded-md border border-rb-line bg-rb-panel p-4" data-testid="admin-score-editor">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-display text-lg font-bold uppercase">Live Scorecard</p>
        {source && <span className="rounded-sm bg-rb-line px-1.5 py-0.5 text-[10px] font-bold uppercase" data-testid="admin-score-source">{source === "admin" ? "Manual" : "Auto feed"}</span>}
        <select data-testid="admin-score-match-select" className={`${inputCls} ml-auto max-w-sm`} value={mid} onChange={(e) => setMid(e.target.value)}>
          <option value="">Select cricket match…</option>
          {cricket.map((m) => <option key={m.id} value={m.id}>{m.in_play ? "● " : ""}{m.name}</option>)}
        </select>
      </div>
      {c && (
        <div className="mt-3 space-y-3">
          {c.innings.map((i, idx) => (
            <div key={i.team} className="flex flex-wrap items-end gap-2 text-[10px] uppercase text-rb-muted">
              <label className="flex items-center gap-1.5 pb-1.5 text-xs normal-case text-white">
                <input type="radio" name="batting" data-testid={`admin-score-batting-${idx}`} checked={c.batting === i.team} onChange={() => setC({ ...c, batting: i.team })} className="accent-[#E5B842]" />
                <span className="w-36 truncate font-semibold">{i.team}</span>
              </label>
              {[["runs", "Runs"], ["wickets", "Wkts"], ["overs", "Overs"]].map(([k, l]) => (
                <label key={k} className="flex flex-col gap-1">{l}
                  <input data-testid={`admin-score-${k}-${idx}`} type="number" step={k === "overs" ? "0.1" : "1"} className={num} value={i[k]} onChange={setInn(idx, k)} />
                </label>
              ))}
            </div>
          ))}
          <div className="flex flex-wrap items-end gap-2 text-[10px] uppercase text-rb-muted">
            <label className="flex flex-col gap-1">Target<input data-testid="admin-score-target" type="number" className={num} value={c.target} onChange={(e) => setC({ ...c, target: e.target.value })} /></label>
            <label className="flex flex-1 flex-col gap-1">Note<input data-testid="admin-score-note" className={`${num} w-full`} value={c.note} maxLength={120} placeholder="e.g. Rain delay" onChange={(e) => setC({ ...c, note: e.target.value })} /></label>
            <button data-testid="admin-score-save-button" onClick={async () => (await save()) && toast.success("Scorecard updated")} className={btn.ok}>Save</button>
            {source === "admin" && <button data-testid="admin-score-auto-button" onClick={toAuto} className={btn.ghost}>Back to auto</button>}
          </div>
          <div className="flex flex-wrap gap-1.5" data-testid="admin-score-ball-buttons">
            <span className="self-center text-[10px] uppercase text-rb-muted">Ball-by-ball ({c.batting}):</span>
            {BALLS.map((b) => (
              <button key={b[0]} data-testid={`admin-score-ball-${b[0].toLowerCase()}`} onClick={() => ball(b)}
                className={`h-8 min-w-[36px] rounded-sm border font-mono text-xs font-bold transition-colors ${b[3] ? "border-[#F85149] text-[#F85149] hover:bg-[#F85149]/10" : b[0] === "4" || b[0] === "6" ? "border-rb-gold text-rb-gold hover:bg-rb-gold/10" : "border-rb-line hover:border-rb-gold"}`}>
                {b[0]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
