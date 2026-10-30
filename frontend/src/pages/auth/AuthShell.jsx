import { Download, Share2 } from "lucide-react";
import { Logo, useAppActions } from "@/components/layout/Header";
import { DISCLAIMER, IMAGES } from "@/lib/constants";

export const Field = ({ label, children }) => (
  <label className="block">
    <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-rb-muted">{label}</span>
    {children}
  </label>
);

export const inputCls =
  "w-full rounded-sm border border-rb-line bg-rb-bg px-3 py-2.5 text-sm outline-none transition-colors focus:border-rb-gold placeholder:text-rb-muted/60";

export const goldBtn =
  "flex w-full items-center justify-center gap-2 rounded-sm bg-rb-gold py-3 text-sm font-bold uppercase text-rb-bg hover:bg-[#F0C755] disabled:opacity-50 transition-colors";

export default function AuthShell({ title, sub, children }) {
  const { downloadApk, shareApp } = useAppActions();
  return (
    <div className="flex min-h-screen bg-rb-bg">
      <div className="grain relative hidden lg:flex lg:w-1/2 flex-col justify-end overflow-hidden">
        <img src={IMAGES.stadium} alt="Stadium" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-rb-bg via-rb-bg/60 to-rb-bg/20" />
        <div className="relative p-12">
          <p className="font-display text-6xl font-extrabold uppercase leading-[0.9]">Every ball.<br /><span className="text-rb-gold">Every bet.</span></p>
          <p className="mt-3 max-w-sm text-sm text-white/70">India's sharpest exchange odds, instant UPI deposits and 24/7 WhatsApp support.</p>
        </div>
      </div>
      <div className="flex w-full lg:w-1/2 items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm rise">
          <Logo />
          <h1 className="mt-8 font-display text-4xl font-extrabold uppercase tracking-tight">{title}</h1>
          {sub && <p className="mt-1 text-sm text-rb-muted">{sub}</p>}
          <div className="mt-6">{children}</div>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <button data-testid="auth-apk-download-button" onClick={downloadApk} className="flex items-center justify-center gap-2 rounded-sm border border-rb-line py-2.5 text-xs font-semibold hover:border-rb-gold transition-colors">
              <Download className="h-4 w-4" /> Android APK
            </button>
            <button data-testid="auth-share-button" onClick={shareApp} className="flex items-center justify-center gap-2 rounded-sm border border-rb-line py-2.5 text-xs font-semibold hover:border-rb-gold transition-colors">
              <Share2 className="h-4 w-4" /> Share app
            </button>
          </div>
          <div className="mt-6 flex gap-3 rounded-sm border border-[#F85149]/40 bg-[#F85149]/5 p-3" data-testid="auth-disclaimer">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-[#F85149] font-display text-xs font-bold text-[#F85149]">18+</span>
            <p className="text-[11px] leading-relaxed text-rb-muted">{DISCLAIMER}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
