import { NavLink } from "react-router-dom";
import { Trophy, Flame, House, Gamepad2, UserCheck } from "lucide-react";

export const NAV_ITEMS = [
  { to: "/sportsbook/cricket", match: "/sportsbook", label: "Sportsbook", icon: Trophy, id: "sportsbook" },
  { to: "/inplay", match: "/inplay", label: "In-play", icon: Flame, id: "inplay" },
  { to: "/", match: "/", label: "Home", icon: House, id: "home", end: true },
  { to: "/casino", match: "/casino", label: "Casino", icon: Gamepad2, id: "casino" },
  { to: "/preferences", match: "/preferences", label: "Preferences", icon: UserCheck, id: "preferences" },
];

export default function BottomNav() {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-50 h-16 border-t border-rb-line bg-rb-panel/[0.98] backdrop-blur md:hidden">
      <div className="grid h-full grid-cols-5">
        {NAV_ITEMS.map(({ to, label, icon: Icon, id, end }) => (
          <NavLink key={id} to={to} end={end} data-testid={`bottom-nav-${id}`}
            className={({ isActive }) => `relative flex flex-col items-center justify-center gap-1 text-[10px] font-semibold uppercase tracking-wide transition-colors ${isActive ? "text-rb-gold" : "text-rb-muted"}`}>
            {({ isActive }) => (
              <>
                {id === "home" ? (
                  <span className={`-mt-6 grid h-12 w-12 place-items-center rounded-full border-4 border-rb-bg ${isActive ? "bg-rb-gold text-rb-bg" : "bg-rb-card text-white"}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                ) : (
                  <Icon className="h-5 w-5" />
                )}
                {label}
                {isActive && id !== "home" && <span className="absolute top-0 h-0.5 w-8 bg-rb-gold" />}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export function DesktopNav() {
  return (
    <div className="hidden md:block border-b border-rb-line bg-rb-bg">
      <div className="mx-auto flex max-w-[1500px] gap-1 px-5">
        {NAV_ITEMS.map(({ to, label, icon: Icon, id, end }) => (
          <NavLink key={id} to={to} end={end} data-testid={`top-nav-${id}`}
            className={({ isActive }) => `flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider transition-colors ${isActive ? "border-rb-gold text-rb-gold" : "border-transparent text-rb-muted hover:text-white"}`}>
            <Icon className="h-4 w-4" /> {label}
          </NavLink>
        ))}
      </div>
    </div>
  );
}
