import { useOdds } from "@/context/OddsContext";

export const toBalls = (o) => Math.floor(o) * 6 + Math.round((o % 1) * 10);
export const fromBalls = (b) => Math.floor(b / 6) + (b % 6) / 10;

const line = (i) =>
  i.runs == null ? i.raw : `${i.runs}${i.wickets != null ? `/${i.wickets}` : ""}${i.overs != null ? ` (${i.overs} ov)` : ""}`;

export default function Scorecard({ match }) {
  const { scores } = useOdds();
  const c = scores[match.id];
  if (!c?.innings?.length) return null;
  const bat = c.innings.find((i) => i.team === c.batting) || c.innings[c.innings.length - 1];
  const balls = bat.overs ? toBalls(bat.overs) : 0;
  const crr = bat.runs != null && balls ? ((bat.runs * 6) / balls).toFixed(2) : null;
  const need = c.target && bat.runs != null ? c.target - bat.runs : null;

  return (
    <div className="mx-3 mt-2 rounded-sm border border-rb-line bg-rb-bg/70 px-3 py-2" data-testid={`scorecard-${match.id}`}>
      <div className="space-y-0.5">
        {c.innings.map((i) => (
          <div key={i.team} className="flex items-center justify-between gap-2 text-xs">
            <span className={`flex items-center gap-1.5 truncate ${i.team === bat.team ? "font-semibold text-white" : "text-rb-muted"}`}>
              {i.team === bat.team && !c.completed && <span className="live-dot h-1.5 w-1.5 rounded-full bg-[#3FB950]" />}
              {i.team}
            </span>
            <span className={`font-mono ${i.team === bat.team ? "font-bold text-rb-gold" : "text-rb-muted"}`} data-testid="scorecard-line">{line(i)}</span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 border-t border-rb-line pt-1.5 font-mono text-[10px] uppercase text-rb-muted">
        {crr && <span data-testid="scorecard-crr">CRR {crr}</span>}
        {c.target && <span>Target {c.target}</span>}
        {need != null && need > 0 && <span className="text-white" data-testid="scorecard-need">Need {need}</span>}
        {c.completed && <span className="text-[#D29922]">Completed</span>}
        {c.note && <span className="normal-case text-white/80">{c.note}</span>}
        <span className="ml-auto">{new Date(c.updated_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
      </div>
    </div>
  );
}
