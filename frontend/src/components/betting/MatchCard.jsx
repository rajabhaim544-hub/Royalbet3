import { useNavigate } from "react-router-dom";
import { Star, Radio } from "lucide-react";
import { useOdds } from "@/context/OddsContext";
import { useAuth } from "@/context/AuthContext";
import { compact } from "@/lib/api";
import FancySection from "@/components/betting/FancySection";
import Scorecard from "@/components/betting/Scorecard";

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

function OddsButton({ match, runner, side }) {
  const { flash, selection, setSelection } = useOdds();
  const { user } = useAuth();
  const nav = useNavigate();
  const key = `${match.id}|${runner.name}|${side}`;
  const f = flash[key];
  const suspended = match.status !== "open";
  const selected = selection && selection.match.id === match.id && selection.runner === runner.name && selection.side === side;
  const base = side === "back" ? "bg-back text-back-ink hover:bg-[#5AA9E6]" : "bg-lay text-lay-ink hover:bg-[#F893A7]";
  const onClick = () => {
    if (suspended) return;
    if (!user) return nav("/login");
    setSelection({ match, runner: runner.name, side, odds: runner[side] });
  };
  return (
    <button data-testid={`odds-${side}-button-${slugify(match.id)}-${slugify(runner.name)}`} onClick={onClick} disabled={suspended}
      className={`flex h-11 w-full min-w-[56px] flex-col items-center justify-center rounded-sm transition-colors ${base} ${f ? (f === "up" ? "flash-up" : "flash-down") : ""} ${selected ? "ring-2 ring-rb-gold" : ""} disabled:opacity-40`}>
      <span className="font-mono text-sm font-bold leading-none">{runner[side].toFixed(2)}</span>
      <span className="mt-0.5 font-mono text-[10px] opacity-75 leading-none">{compact(runner[`${side}_size`])}</span>
    </button>
  );
}

export default function MatchCard({ match, index = 0 }) {
  const { pinned, togglePin } = useOdds();
  const start = new Date(match.start_time);
  const isPinned = pinned.includes(match.id);
  return (
    <div className="rise overflow-hidden rounded-md border border-rb-line bg-rb-panel" style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }} data-testid={`match-card-${slugify(match.id)}`}>
      <div className="flex items-center gap-2 border-b border-rb-line px-3 py-2">
        {match.in_play ? (
          <span className="flex items-center gap-1 rounded-sm bg-[#2EA043]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#3FB950]">
            <Radio className="live-dot h-3 w-3" /> In-play
          </span>
        ) : (
          <span className="font-mono text-[11px] text-rb-muted">{start.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
        )}
        <span className="truncate text-[11px] uppercase tracking-wider text-rb-muted">{match.league}</span>
        {match.status === "suspended" && <span className="rounded-sm bg-[#D29922]/20 px-1.5 text-[10px] font-bold uppercase text-[#D29922]">Suspended</span>}
        <button data-testid={`match-pin-button-${slugify(match.id)}`} onClick={() => togglePin(match.id)} className="ml-auto text-rb-muted hover:text-rb-gold transition-colors" title="Add to Multi Markets">
          <Star className={`h-4 w-4 ${isPinned ? "fill-rb-gold text-rb-gold" : ""}`} />
        </button>
      </div>
      <div className="px-3 pt-2">
        <p className="text-sm font-semibold">{match.name}</p>
        {match.score && <p className="font-mono text-xs text-rb-gold" data-testid="match-score">{match.score}</p>}
      </div>
      {match.sport === "cricket" && <Scorecard match={match} />}
      <div className="px-3 pb-3 pt-2">
        <div className="mb-1 grid grid-cols-[1fr_64px_64px] gap-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-rb-muted sm:grid-cols-[1fr_72px_72px]">
          <span />
          <span>Back</span>
          <span>Lay</span>
        </div>
        <div className="space-y-1.5">
          {match.runners.map((r) => (
            <div key={r.name} className="grid grid-cols-[1fr_64px_64px] items-center gap-1.5 sm:grid-cols-[1fr_72px_72px]">
              <span className="truncate text-xs font-medium text-white/90">{r.name}</span>
              <OddsButton match={match} runner={r} side="back" />
              <OddsButton match={match} runner={r} side="lay" />
            </div>
          ))}
        </div>
      </div>
      {match.sport === "cricket" && <FancySection match={match} />}
    </div>
  );
}
