import { useState } from "react";
import { Headset, MessageCircle, X, Clock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

export const waLink = (number, text = "") =>
  `https://wa.me/${(number || "").replace(/\D/g, "")}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

export default function SupportWidget() {
  const { config, user } = useAuth();
  const [open, setOpen] = useState(false);
  const number = config?.whatsapp_number;

  return (
    <div className="fixed bottom-20 right-4 z-40 flex flex-col items-end gap-3 md:bottom-6 md:right-6">
      {open && (
        <div className="rise w-72 rounded-lg border border-rb-line bg-rb-panel p-4 shadow-2xl" data-testid="support-panel">
          <div className="flex items-center justify-between">
            <p className="font-display text-lg font-bold uppercase">Live Help</p>
            <button data-testid="support-close-button" onClick={() => setOpen(false)}><X className="h-4 w-4 text-rb-muted" /></button>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-rb-muted"><Clock className="h-3.5 w-3.5" /> Available 24/7 — avg. reply under 2 min</p>
          <a data-testid="support-whatsapp-link" href={waLink(number, `Hi Royalbet support${user ? `, my username is ${user.username}` : ""}.`)} target="_blank" rel="noreferrer"
            className="mt-4 flex items-center justify-center gap-2 rounded-sm bg-wa py-2.5 text-sm font-bold text-white hover:brightness-110 transition">
            <MessageCircle className="h-4 w-4" /> Chat on WhatsApp
          </a>
          <a data-testid="support-deposit-help-link" href={waLink(number, "I need help with a deposit / withdrawal.")} target="_blank" rel="noreferrer"
            className="mt-2 block rounded-sm border border-rb-line py-2 text-center text-xs font-semibold text-rb-muted hover:text-white transition-colors">
            Deposit / Withdrawal help
          </a>
        </div>
      )}
      <button data-testid="support-widget-button" onClick={() => setOpen(!open)}
        className="grid h-14 w-14 place-items-center rounded-full bg-wa text-white shadow-lg shadow-wa/30 hover:scale-110 transition-transform">
        {open ? <X className="h-6 w-6" /> : <Headset className="h-6 w-6" />}
      </button>
    </div>
  );
}
