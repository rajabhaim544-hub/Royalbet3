import { useNavigate } from "react-router-dom";
import { useOdds } from "@/context/OddsContext";
import { useAuth } from "@/context/AuthContext";

function FancyButton({ f, match, side }) {
  const { selection, setSelection } = useOdds();
  const { user } = useAuth();
  const nav = useNavigate();
  const line = side === "yes" ? f.line_yes : f.line_no;
  const rate = side === "yes" ? f.rate_yes : f.rate_no;
  const selected = selection?.type === "fancy" && selection.fancy.id === f.id && selection.side === side;
  const base = side === "yes" ? "bg-back text-back-ink hover:bg-[#5AA9E6]" : "bg-lay text-lay-ink hover:bg-[#F893A7]";
  const click = () => {
    if (f.status !== "open") return;
    if (!user) return nav("/login");
    setSelection({ type: "fancy", fancy: f, match, side, line, rate, runner: f.name });
  };
  return (
    <button data-testid={`fancy-${side}-button-${f.id}`} onClick={click} disabled={f.status !== "open"}
      className={`flex h-11 w-full min-w-[56px] flex-col items-center justify-center rounded-sm transition-colors ${base} ${selected ? "ring-2 ring-rb-gold" : ""} disabled:opacity-40`}>
      <span className="font-mono text-sm font-bold leading-none">{line}</span>
      <span className="mt-0.5 font-mono text-[10px] opacity-75 leading-none">{rate}</span>
    </button>
  );
}

export default function FancySection({ match }) {
  const { fancy } = useOdds();
  const list = fancy.filter((f) => f.match_id === match.id);
  if (!list.length) return null;
  return (
    <div className="border-t border-rb-line px-3 pb-3 pt-2" data-testid={`fancy-section-${match.id}`}>
      <div className="mb-1 grid grid-cols-[1fr_64px_64px] gap-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-rb-muted sm:grid-cols-[1fr_72px_72px]">
        <span className="text-left text-rb-gold">Fancy · Session</span>
        <span>No</span>
        <span>Yes</span>
      </div>
      <div className="space-y-1.5">
        {list.map((f) => (
          <div key={f.id} className="relative grid grid-cols-[1fr_64px_64px] items-center gap-1.5 sm:grid-cols-[1fr_72px_72px]">
            <span className="truncate text-xs font-medium text-white/90">
              {f.name}
              <span className="ml-1.5 rounded-sm bg-rb-line px-1 text-[9px] uppercase text-rb-muted">{f.kind === "over" ? "Over" : "Session"}</span>
            </span>
            <FancyButton f={f} match={match} side="no" />
            <FancyButton f={f} match={match} side="yes" />
            {f.status === "suspended" && (
              <span className="pointer-events-none absolute right-0 top-0 grid h-full w-[134px] place-items-center rounded-sm bg-rb-bg/80 text-[10px] font-bold uppercase text-[#D29922] sm:w-[150px]">Suspended</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
