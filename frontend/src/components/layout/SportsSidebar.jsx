import { NavLink } from "react-router-dom";
import { SPORTS } from "@/lib/constants";
import { useOdds } from "@/context/OddsContext";

export const useSportCounts = () => {
  const { matches, pinned } = useOdds();
  const counts = { "multi-markets": matches.filter((m) => pinned.includes(m.id)).length };
  matches.forEach((m) => (counts[m.sport] = (counts[m.sport] || 0) + 1));
  return counts;
};

export default function SportsSidebar() {
  const counts = useSportCounts();
  return (
    <aside className="hidden md:block w-60 shrink-0 border-r border-rb-line bg-rb-bg">
      <div className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto no-scrollbar py-3">
        <p className="px-4 pb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-rb-muted">Sports</p>
        {SPORTS.map(({ slug, name, icon: Icon }) => (
          <NavLink key={slug} to={`/sportsbook/${slug}`} data-testid={`sidebar-sport-${slug}`}
            className={({ isActive }) => `group flex items-center gap-3 border-l-2 px-4 py-2 text-xs font-medium transition-colors ${isActive ? "border-rb-gold bg-rb-panel text-white" : "border-transparent text-rb-muted hover:bg-rb-panel hover:text-white"}`}>
            <Icon className="h-4 w-4 group-hover:text-rb-gold transition-colors" />
            <span className="flex-1">{name}</span>
            {counts[slug] ? <span className="font-mono text-[10px] text-rb-muted">{counts[slug]}</span> : null}
          </NavLink>
        ))}
      </div>
    </aside>
  );
}
