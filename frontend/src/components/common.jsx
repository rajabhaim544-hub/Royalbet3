import { useOdds } from "@/context/OddsContext";

export const PageTitle = ({ children, sub, right }) => (
  <div className="mb-4 flex items-end justify-between gap-3">
    <div>
      <h1 className="font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight leading-none">{children}</h1>
      {sub && <p className="mt-1 text-xs text-rb-muted">{sub}</p>}
    </div>
    {right}
  </div>
);

export const FeedBadge = () => {
  const { source, connected } = useOdds();
  return (
    <span data-testid="odds-feed-status" className="flex items-center gap-1.5 rounded-sm border border-rb-line px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-rb-muted">
      <span className={`h-1.5 w-1.5 rounded-full ${connected ? "bg-[#3FB950] live-dot" : "bg-[#F85149]"}`} />
      {connected ? "Live" : "Offline"} · {source === "live_api" ? "Live feed" : "Simulated feed"}
    </span>
  );
};

export const Empty = ({ text = "No markets available right now." }) => (
  <div className="rounded-md border border-dashed border-rb-line p-10 text-center text-sm text-rb-muted" data-testid="empty-state">{text}</div>
);
