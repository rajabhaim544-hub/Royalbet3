import { Link, useNavigate } from "react-router-dom";
import { Crown, Download, Share2, Wallet, UserRound, LogIn } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { copyText, inr } from "@/lib/api";

export function useAppActions() {
  const { config } = useAuth();
  const downloadApk = () => {
    if (config?.apk_url) window.open(config.apk_url, "_blank");
    else toast.info("Android app is coming soon. You can add this site to your home screen meanwhile.");
  };
  const shareApp = async () => {
    const data = { title: "Royalbet", text: "Join me on Royalbet — live sports exchange & casino.", url: window.location.origin };
    if (navigator.share) {
      try { await navigator.share(data); } catch { /* cancelled */ }
    } else if (await copyText(data.url)) toast.success("App link copied. Share it with your friends!");
  };
  return { downloadApk, shareApp };
}

export const Logo = ({ to = "/" }) => (
  <Link to={to} data-testid="header-logo-link" className="flex items-center gap-1.5 shrink-0">
    <span className="grid h-8 w-8 place-items-center rounded-sm bg-rb-gold text-rb-bg"><Crown className="h-5 w-5" strokeWidth={2.5} /></span>
    <span className="font-display text-2xl font-extrabold uppercase tracking-tight leading-none">
      Royal<span className="text-rb-gold">bet</span>
    </span>
  </Link>
);

const Stat = ({ label, value, testid, tone = "" }) => (
  <div className="flex flex-col leading-tight" data-testid={testid}>
    <span className="text-[9px] font-medium uppercase tracking-wider text-rb-muted">{label}</span>
    <span className={`font-mono text-xs sm:text-sm font-bold ${tone}`}>{value}</span>
  </div>
);

export default function Header() {
  const { user } = useAuth();
  const nav = useNavigate();
  const { downloadApk, shareApp } = useAppActions();

  return (
    <header className="sticky top-0 z-40 border-b border-rb-line bg-rb-panel/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 sm:h-16 max-w-[1500px] items-center gap-3 px-3 sm:px-5">
        <Logo />
        <div className="ml-auto flex items-center gap-2 sm:gap-4">
          <button data-testid="header-apk-download-button" onClick={downloadApk} className="hidden sm:flex items-center gap-1 text-xs text-rb-muted hover:text-white transition-colors">
            <Download className="h-4 w-4" /> APK
          </button>
          <button data-testid="header-share-button" onClick={shareApp} className="hidden sm:flex items-center gap-1 text-xs text-rb-muted hover:text-white transition-colors">
            <Share2 className="h-4 w-4" /> Share
          </button>
          {user ? (
            <>
              <div className="flex items-center gap-3 rounded-sm border border-rb-line bg-rb-bg/60 px-2.5 py-1">
                <Stat label="Balance" value={inr(user.balance)} testid="header-balance-display" tone="text-white" />
                <Stat label="Exposure" value={inr(user.exposure)} testid="header-exposure-display" tone="text-[#F85149]" />
                <div className="hidden sm:block"><Stat label="Bonus" value={inr(user.bonus)} testid="header-bonus-display" tone="text-rb-gold" /></div>
              </div>
              <button data-testid="header-deposit-button" onClick={() => nav("/wallet/deposit")} className="hidden sm:flex items-center gap-1.5 rounded-sm bg-rb-gold px-3 py-2 text-xs font-bold uppercase text-rb-bg hover:bg-[#F0C755] transition-colors">
                <Wallet className="h-4 w-4" /> Deposit
              </button>
              <button data-testid="header-profile-button" onClick={() => nav("/preferences")} className="grid h-9 w-9 place-items-center rounded-full border border-rb-line bg-rb-card hover:border-rb-gold transition-colors">
                <UserRound className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link to="/login" data-testid="header-login-button" className="flex items-center gap-1 rounded-sm border border-rb-line px-3 py-2 text-xs font-semibold uppercase hover:border-rb-gold transition-colors">
                <LogIn className="h-4 w-4" /> Login
              </Link>
              <Link to="/register" data-testid="header-register-button" className="rounded-sm bg-rb-gold px-3 py-2 text-xs font-bold uppercase text-rb-bg hover:bg-[#F0C755] transition-colors">
                Sign up
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
