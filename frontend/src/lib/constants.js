import {
  Activity, CircleDot, Circle, Dog, Dribbble, Flag, Hexagon, Landmark, Layers, Shield, Snowflake,
  Swords, Target, TrendingUp, Trophy, Zap, Volleyball as VolleyIcon,
} from "lucide-react";

export const SPORTS = [
  { slug: "cricket", name: "Cricket", icon: CircleDot },
  { slug: "football", name: "Football", icon: Hexagon },
  { slug: "tennis", name: "Tennis", icon: Circle },
  { slug: "kabaddi", name: "Kabaddi", icon: Zap },
  { slug: "basketball", name: "Basketball", icon: Dribbble },
  { slug: "baseball", name: "Baseball", icon: Trophy },
  { slug: "greyhound", name: "Greyhound Racing", icon: Dog },
  { slug: "horse-racing", name: "Horse Racing", icon: Flag },
  { slug: "volleyball", name: "Volleyball", icon: VolleyIcon || Circle },
  { slug: "darts", name: "Darts", icon: Target },
  { slug: "futsal", name: "Futsal", icon: Hexagon },
  { slug: "table-tennis", name: "Table Tennis", icon: Activity },
  { slug: "binary", name: "Binary", icon: TrendingUp },
  { slug: "politics", name: "Politics", icon: Landmark },
  { slug: "ice-hockey", name: "Ice Hockey", icon: Snowflake },
  { slug: "mma", name: "MMA", icon: Swords },
  { slug: "rugby", name: "Rugby", icon: Shield },
  { slug: "multi-markets", name: "Multi Markets", icon: Layers },
];

export const sportName = (slug) => SPORTS.find((s) => s.slug === slug)?.name || slug;

export const IMAGES = {
  cricket: "https://images.unsplash.com/photo-1675693303492-9a5bc898bf94?crop=entropy&cs=srgb&fm=jpg&q=80&w=1600",
  stadium: "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?crop=entropy&cs=srgb&fm=jpg&q=80&w=1600",
  roulette: "https://images.unsplash.com/photo-1517232115160-ff93364542dd?crop=entropy&cs=srgb&fm=jpg&q=80&w=1200",
  poker: "https://images.unsplash.com/photo-1626775238053-4315516eedc9?crop=entropy&cs=srgb&fm=jpg&q=80&w=1200",
};

export const DISCLAIMER =
  "18+ only. Gambling involves financial risk and can be addictive. Please play responsibly and only bet what you can afford to lose. Online betting may be restricted in your state or country — it is your responsibility to comply with local laws.";
