import { toast } from "sonner";
import { PageTitle } from "@/components/common";
import { IMAGES } from "@/lib/constants";

const GAMES = [
  ["Live Roulette", IMAGES.roulette, "Live"], ["Teen Patti", IMAGES.poker, "Popular"], ["Andar Bahar", IMAGES.poker, "Live"],
  ["Dragon Tiger", IMAGES.roulette, "Fast"], ["Baccarat", IMAGES.poker, "Live"], ["Lucky 7", IMAGES.roulette, "Fast"],
  ["32 Cards", IMAGES.poker, "New"], ["Aviator", IMAGES.stadium, "Crash"],
];

export default function Casino() {
  return (
    <div>
      <PageTitle sub="Live dealer & instant games">Casino</PageTitle>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" data-testid="casino-grid">
        {GAMES.map(([name, img, tag], i) => (
          <button key={name} data-testid={`casino-game-${name.toLowerCase().replace(/\s+/g, "-")}`} onClick={() => toast.info(`${name} is coming soon.`)}
            className="rise group relative h-40 overflow-hidden rounded-md border border-rb-line text-left" style={{ animationDelay: `${i * 50}ms` }}>
            <img src={img} alt={name} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110" />
            <div className="absolute inset-0 bg-gradient-to-t from-rb-bg via-rb-bg/40 to-transparent" />
            <span className="absolute left-2 top-2 rounded-sm bg-rb-gold px-1.5 py-0.5 text-[9px] font-bold uppercase text-rb-bg">{tag}</span>
            <span className="absolute right-2 top-2 rounded-sm bg-rb-bg/80 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-rb-muted">Coming soon</span>
            <p className="absolute bottom-3 left-3 font-display text-lg font-bold uppercase">{name}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
