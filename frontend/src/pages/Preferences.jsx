import { Link, useNavigate } from "react-router-dom";
import {
  ArrowDownToLine, ArrowUpFromLine, ListChecks, FileText, TrendingUp, Receipt, RotateCw, Target,
  SlidersHorizontal, KeyRound, UserRound, LogOut, ChevronRight, Download, Share2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { inr } from "@/lib/api";
import { useAppActions } from "@/components/layout/Header";

const MENU = [
  ["Deposit", "/wallet/deposit", ArrowDownToLine], ["Withdraw", "/wallet/withdraw", ArrowUpFromLine],
  ["Deposit History", "/reports/deposits", ArrowDownToLine], ["Withdraw History", "/reports/withdrawals", ArrowUpFromLine],
  ["My Bets", "/reports/bets", ListChecks], ["Account Statement", "/reports/statement", FileText],
  ["P/L Statement", "/reports/pl", TrendingUp], ["My Transactions", "/reports/transactions", Receipt],
  ["Turnover History", "/reports/turnover", RotateCw], ["Deposit Turnover", "/reports/deposit-turnover", Target],
  ["Stake Settings", "/preferences/stakes", SlidersHorizontal], ["Change Password", "/preferences/password", KeyRound],
  ["My Profile", "/preferences/profile", UserRound],
];

export default function Preferences() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const { downloadApk, shareApp } = useAppActions();

  return (
    <div className="mx-auto max-w-2xl">
      <div className="grain relative overflow-hidden rounded-md border border-rb-line bg-rb-panel p-5">
        <p className="text-[10px] uppercase tracking-[0.2em] text-rb-muted">Signed in as</p>
        <p className="font-display text-3xl font-extrabold uppercase" data-testid="preferences-username">{user.username}</p>
        {user.is_demo && <span className="mt-1 inline-block rounded-sm bg-rb-gold/15 px-2 py-0.5 text-[10px] font-bold uppercase text-rb-gold">Demo</span>}
        <div className="mt-4 grid grid-cols-3 gap-3 border-t border-rb-line pt-4">
          {[["Balance", user.balance, "text-white"], ["Exposure", user.exposure, "text-[#F85149]"], ["Bonus", user.bonus, "text-rb-gold"]].map(([l, v, c]) => (
            <div key={l}><p className="text-[10px] uppercase tracking-wider text-rb-muted">{l}</p><p className={`font-mono text-base font-bold ${c}`}>{inr(v)}</p></div>
          ))}
        </div>
      </div>
      <div className="mt-4 divide-y divide-rb-line overflow-hidden rounded-md border border-rb-line bg-rb-panel" data-testid="preferences-menu">
        {MENU.map(([label, to, Icon]) => (
          <Link key={to} to={to} data-testid={`preferences-link-${label.toLowerCase().replace(/[^a-z]+/g, "-")}`}
            className="group flex items-center gap-3 px-4 py-3.5 text-sm transition-colors hover:bg-rb-card">
            <Icon className="h-4 w-4 text-rb-gold" />
            <span className="flex-1">{label}</span>
            <ChevronRight className="h-4 w-4 text-rb-muted transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
        <button data-testid="preferences-apk-button" onClick={downloadApk} className="flex w-full items-center gap-3 px-4 py-3.5 text-sm hover:bg-rb-card"><Download className="h-4 w-4 text-rb-gold" /> Download Android app</button>
        <button data-testid="preferences-share-button" onClick={shareApp} className="flex w-full items-center gap-3 px-4 py-3.5 text-sm hover:bg-rb-card"><Share2 className="h-4 w-4 text-rb-gold" /> Share with friends</button>
        <button data-testid="preferences-logout-button" onClick={() => { logout(); nav("/"); }} className="flex w-full items-center gap-3 px-4 py-3.5 text-sm text-[#F85149] hover:bg-rb-card"><LogOut className="h-4 w-4" /> Logout</button>
      </div>
    </div>
  );
}
