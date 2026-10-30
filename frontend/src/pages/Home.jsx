import { Link } from "react-router-dom";
import { ArrowRight, Flame } from "lucide-react";
import { useOdds } from "@/context/OddsContext";
import { useAuth } from "@/context/AuthContext";
import MatchCard from "@/components/betting/MatchCard";
import { FeedBadge, Empty } from "@/components/common";
import { IMAGES, SPORTS } from "@/lib/constants";
import { useSportCounts } from "@/components/layout/SportsSidebar";

const Section = ({ title, to, children, testid }) => (
  <section className="mt-8" data-testid={testid}>
    <div className="mb-3 flex items-center justify-between">
      <h2 className="font-display text-xl sm:text-2xl font-bold uppercase tracking-tight">{title}</h2>
      {to && <Link to={to} className="flex items-center gap-1 text-xs font-semibold text-rb-gold hover:underline">View all <ArrowRight className="h-3.5 w-3.5" /></Link>}
    </div>
    {children}
  </section>
);

export default function Home() {
  const { matches } = useOdds();
  const { user } = useAuth();
  const counts = useSportCounts();
  const inplay = matches.filter((m) => m.in_play).slice(0, 4);
  const cricket = matches.filter((m) => m.sport === "cricket").slice(0, 4);

  return (
    <div>
      <div className="grain relative overflow-hidden rounded-lg border border-rb-line" data-testid="home-hero">
        <img src={IMAGES.cricket} alt="Cricket under floodlights" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-rb-bg via-rb-bg/85 to-rb-bg/10" />
        <div className="relative max-w-xl px-5 py-10 sm:px-10 sm:py-16">
          <span className="inline-flex items-center gap-1.5 rounded-sm bg-rb-gold/15 px-2 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-rb-gold">
            <Flame className="h-3 w-3" /> Cricket season is live
          </span>
          <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold uppercase leading-[0.9] tracking-tight">
            Back it. Lay it.<br /><span className="text-rb-gold">Own the odds.</span>
          </h1>
          <p className="mt-3 max-w-md text-sm text-white/75">Exchange-style odds on cricket, football, tennis, kabaddi and 14 more sports — updated live, settled fast.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            {user ? (
              <Link to="/wallet/deposit" data-testid="hero-deposit-button" className="rounded-sm bg-rb-gold px-5 py-3 text-sm font-bold uppercase text-rb-bg hover:bg-[#F0C755] transition-colors">Deposit now</Link>
            ) : (
              <Link to="/register" data-testid="hero-register-button" className="rounded-sm bg-rb-gold px-5 py-3 text-sm font-bold uppercase text-rb-bg hover:bg-[#F0C755] transition-colors">Create account</Link>
            )}
            <Link to="/inplay" data-testid="hero-inplay-button" className="rounded-sm border border-white/30 px-5 py-3 text-sm font-bold uppercase hover:border-rb-gold transition-colors">Bet in-play</Link>
          </div>
        </div>
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar" data-testid="home-sport-chips">
        {SPORTS.map(({ slug, name, icon: Icon }) => (
          <Link key={slug} to={`/sportsbook/${slug}`} data-testid={`home-sport-chip-${slug}`}
            className="flex shrink-0 items-center gap-2 rounded-sm border border-rb-line bg-rb-panel px-3 py-2 text-xs font-semibold hover:border-rb-gold transition-colors">
            <Icon className="h-4 w-4 text-rb-gold" /> {name}
            {counts[slug] ? <span className="font-mono text-[10px] text-rb-muted">{counts[slug]}</span> : null}
          </Link>
        ))}
      </div>

      <Section title="In-play now" to="/inplay" testid="home-inplay-section">
        <div className="mb-3"><FeedBadge /></div>
        {inplay.length ? <div className="grid gap-3 lg:grid-cols-2">{inplay.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)}</div> : <Empty text="No live matches at the moment." />}
      </Section>

      <Section title="Top cricket" to="/sportsbook/cricket" testid="home-cricket-section">
        {cricket.length ? <div className="grid gap-3 lg:grid-cols-2">{cricket.map((m, i) => <MatchCard key={m.id} match={m} index={i} />)}</div> : <Empty />}
      </Section>

      <Section title="Casino" to="/casino" testid="home-casino-section">
        <Link to="/casino" className="grid grid-cols-2 gap-3">
          {[["Live Roulette", IMAGES.roulette], ["Teen Patti & Poker", IMAGES.poker]].map(([t, img]) => (
            <div key={t} className="group relative h-32 sm:h-44 overflow-hidden rounded-md border border-rb-line">
              <img src={img} alt={t} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
              <div className="absolute inset-0 bg-gradient-to-t from-rb-bg to-transparent" />
              <p className="absolute bottom-3 left-3 font-display text-lg font-bold uppercase">{t}</p>
            </div>
          ))}
        </Link>
      </Section>
    </div>
  );
}
