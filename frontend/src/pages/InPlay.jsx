import { useOdds } from "@/context/OddsContext";
import MatchCard from "@/components/betting/MatchCard";
import { FeedBadge, Empty, PageTitle } from "@/components/common";
import { SPORTS } from "@/lib/constants";

export default function InPlay() {
  const { matches } = useOdds();
  const live = matches.filter((m) => m.in_play);
  const groups = SPORTS.map((s) => ({ ...s, items: live.filter((m) => m.sport === s.slug) })).filter((g) => g.items.length);

  return (
    <div>
      <PageTitle sub={`${live.length} live markets`} right={<FeedBadge />}>In-play</PageTitle>
      {!groups.length && <Empty text="No live matches right now." />}
      {groups.map(({ slug, name, icon: Icon, items }) => (
        <section key={slug} className="mb-6" data-testid={`inplay-group-${slug}`}>
          <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-bold uppercase"><Icon className="h-4 w-4 text-rb-gold" /> {name}</h2>
          <div className="grid gap-3 lg:grid-cols-2">{items.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)}</div>
        </section>
      ))}
    </div>
  );
}
