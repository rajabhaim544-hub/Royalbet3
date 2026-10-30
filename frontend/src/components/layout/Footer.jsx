import { Link } from "react-router-dom";
import { Lock, ShieldCheck } from "lucide-react";
import { DISCLAIMER } from "@/lib/constants";
import { Logo } from "@/components/layout/Header";

export default function Footer() {
  return (
    <footer className="mt-10 border-t border-rb-line bg-rb-panel px-4 pb-24 pt-8 md:pb-8" data-testid="site-footer">
      <div className="mx-auto max-w-[1500px] grid gap-6 md:grid-cols-[1.2fr_2fr]">
        <div className="space-y-3">
          <Logo />
          <div className="flex flex-wrap gap-3 text-[11px] text-rb-muted">
            <span className="flex items-center gap-1"><Lock className="h-3.5 w-3.5 text-[#2EA043]" /> 256-bit SSL secured</span>
            <span className="flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-[#2EA043]" /> Verified payouts</span>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-sm border border-[#F85149]/40 bg-[#F85149]/5 p-3" data-testid="footer-disclaimer">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-[#F85149] font-display text-sm font-bold text-[#F85149]">18+</span>
            <p className="text-xs leading-relaxed text-rb-muted">{DISCLAIMER}</p>
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-rb-muted">
            <Link to="/preferences" className="hover:text-white">My Account</Link>
            <Link to="/reports/bets" className="hover:text-white">My Bets</Link>
            <a href="https://www.begambleaware.org" target="_blank" rel="noreferrer" className="hover:text-white">Responsible Gambling</a>
            <span>© {new Date().getFullYear()} Royalbet</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
