import { NavLink, useParams } from "react-router-dom";
import { useOdds } from "@/context/OddsContext";
import MatchCard from "@/components/betting/MatchCard";
import { FeedBadge, Empty, PageTitle } from "@/components/common";
import { SPORTS, sportName } from "@/lib/constants";

export default function Sportsbook() {
  const { sport = "cricket" } = useParams();
  const { matches, pinned } = useOdds();
  const list = sport === "multi-markets" ? matches.filter((m) => pinned.includes(m.id)) : matches.filter((m) => m.sport === sport);
  const sorted = [...list].sort((a, b) => Number(b.in_play) - Number(a.in_play) || a.start_time.localeCompare(b.start_time));

  return (
    <div>
      <div className="-mx-3 mb-4 flex gap-1.5 overflow-x-auto px-3 no-scrollbar md:hidden">
        {SPORTS.map(({ slug, name }) => (
          <NavLink key={slug} to={`/sportsbook/${slug}`} data-testid={`sport-tab-${slug}`}
            className={({ isActive }) => `shrink-0 rounded-sm px-3 py-1.5 text-xs font-semibold transition-colors ${isActive ? "bg-rb-gold text-rb-bg" : "bg-rb-panel text-rb-muted border border-rb-line"}`}>{name}</NavLink>
        ))}
      </div>
      <PageTitle sub={sport === "multi-markets" ? "Tap the star on any market to pin it here." : `${sorted.length} markets`} right={<FeedBadge />}>
        {sportName(sport)}
      </PageTitle>
      {sorted.length ? (
        <div className="grid gap-3 lg:grid-cols-2" data-testid="sportsbook-match-list">
          {sorted.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)}
        </div>
      ) : (
        <Empty text={sport === "multi-markets" ? "No pinned markets yet." : `No ${sportName(sport)} markets open right now. Check back soon.`} />
      )}
    </div>
  );
}
