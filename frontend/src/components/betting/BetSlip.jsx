import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useOdds } from "@/context/OddsContext";
import { useAuth } from "@/context/AuthContext";
import { api, errMsg, inr } from "@/lib/api";

export default function BetSlip() {
  const { selection, setSelection, matches } = useOdds();
  const { user, refresh } = useAuth();
  const [stake, setStake] = useState("");
  const [busy, setBusy] = useState(false);

  const live = selection && matches.find((m) => m.id === selection.match.id)?.runners.find((r) => r.name === selection.runner);
  const odds = live ? live[selection.side] : selection?.odds;

  useEffect(() => setStake(""), [selection?.match.id, selection?.runner, selection?.side]);
  if (!selection || !user) return null;

  const s = Number(stake) || 0;
  const isBack = selection.side === "back";
  const profit = isBack ? s * (odds - 1) : s;
  const liability = isBack ? s : s * (odds - 1);

  const place = async () => {
    setBusy(true);
    try {
      await api.post("/bets", { match_id: selection.match.id, runner: selection.runner, side: selection.side, odds, stake: s });
      toast.success(`Bet placed: ${selection.side.toUpperCase()} ${selection.runner} @ ${odds.toFixed(2)}`);
      setSelection(null);
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-x-0 bottom-16 z-50 px-2 md:bottom-6 md:left-auto md:right-24 md:w-[380px] md:px-0" data-testid="betslip">
      <div className={`rise rounded-lg border-t-4 bg-rb-panel shadow-2xl border border-rb-line ${isBack ? "border-t-back" : "border-t-lay"}`}>
        <div className="flex items-center justify-between px-4 pt-3">
          <span className={`rounded-sm px-2 py-0.5 text-[10px] font-bold uppercase ${isBack ? "bg-back text-back-ink" : "bg-lay text-lay-ink"}`} data-testid="betslip-side-badge">
            {isBack ? "Back (Bet for)" : "Lay (Bet against)"}
          </span>
          <button data-testid="betslip-close-button" onClick={() => setSelection(null)}><X className="h-4 w-4 text-rb-muted" /></button>
        </div>
        <div className="px-4 pt-2">
          <p className="text-sm font-bold">{selection.runner}</p>
          <p className="text-xs text-rb-muted truncate">{selection.match.name}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 px-4 pt-3">
          <div className="rounded-sm border border-rb-line bg-rb-bg px-3 py-2">
            <p className="text-[10px] uppercase text-rb-muted">Odds</p>
            <p className="font-mono text-lg font-bold" data-testid="betslip-odds">{odds?.toFixed(2)}</p>
          </div>
          <div className="rounded-sm border border-rb-line bg-rb-bg px-3 py-2 focus-within:border-rb-gold">
            <p className="text-[10px] uppercase text-rb-muted">Stake (₹)</p>
            <input data-testid="betslip-stake-input" type="number" inputMode="numeric" value={stake} onChange={(e) => setStake(e.target.value)} placeholder="0"
              className="w-full bg-transparent font-mono text-lg font-bold outline-none" />
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 px-4 pt-2">
          {(user.stake_presets || []).map((v) => (
            <button key={v} data-testid={`betslip-stake-preset-${v}`} onClick={() => setStake(String(s + v))}
              className="rounded-sm border border-rb-line bg-rb-card px-2.5 py-1 font-mono text-xs hover:border-rb-gold transition-colors">+{v}</button>
          ))}
          <Link to="/preferences/stakes" className="ml-auto self-center text-[11px] text-rb-muted underline hover:text-white">Edit stakes</Link>
        </div>
        <div className="mt-3 flex justify-between border-t border-rb-line px-4 py-2 text-xs">
          <span className="text-rb-muted">Profit <b className="font-mono text-[#3FB950]" data-testid="betslip-profit">{inr(profit)}</b></span>
          <span className="text-rb-muted">Liability <b className="font-mono text-[#F85149]" data-testid="betslip-liability">{inr(liability)}</b></span>
        </div>
        <div className="px-4 pb-4">
          <button data-testid="betslip-place-bet-button" disabled={busy || s < 100 || selection.match.status !== "open"} onClick={place}
            className="flex w-full items-center justify-center gap-2 rounded-sm bg-rb-gold py-3 text-sm font-bold uppercase text-rb-bg hover:bg-[#F0C755] disabled:opacity-40 transition-colors">
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Place bet {s >= 100 ? inr(s) : "(min ₹100)"}
          </button>
          {user.is_demo && <p className="mt-2 text-center text-[11px] text-rb-muted">Demo account — practice balance only</p>}
        </div>
      </div>
    </div>
  );
}
