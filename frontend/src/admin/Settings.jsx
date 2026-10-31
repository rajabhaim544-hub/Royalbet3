import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Loader2, Plus } from "lucide-react";
import UpiCard from "@/admin/UpiCard";
import { api, errMsg } from "@/lib/api";
import { useAdmin } from "@/admin/AdminContext";
import { PageTitle } from "@/components/common";
import { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";

const Section = ({ title, children }) => (
  <div className="rounded-md border border-rb-line bg-rb-panel p-4">
    <p className="mb-3 font-display text-lg font-bold uppercase">{title}</p>
    <div className="grid gap-3 sm:grid-cols-2">{children}</div>
  </div>
);

export default function Settings() {
  const { can } = useAdmin();
  const [s, setS] = useState(null);
  const editable = can("super_admin");
  const [downloading, setDownloading] = useState(false);
  const [savedLen, setSavedLen] = useState(0);
  const [zipPw, setZipPw] = useState("");
  const download = async (e) => {
    e.preventDefault();
    if (!zipPw) return toast.error("Enter your admin password");
    setDownloading(true);
    try {
      const r = await api.post("/admin/source-zip", { password: zipPw }, { responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = "royalbet_source.zip";
      a.click();
      URL.revokeObjectURL(url);
      setZipPw("");
      toast.success("Latest source code (with .env keys) downloaded — keep it private");
    } catch (err) {
      const blob = err?.response?.data;
      let msg = errMsg(err);
      if (blob instanceof Blob) { try { msg = JSON.parse(await blob.text()).detail || msg; } catch { /* keep msg */ } }
      toast.error(msg);
    }
    setDownloading(false);
  };
  useEffect(() => { api.get("/admin/settings").then((r) => { setS(r.data); setSavedLen(r.data.upi_options?.length || 0); }); }, []);
  if (!s) return null;

  const setPath = (group, key) => (e) => setS({ ...s, [group]: { ...s[group], [key]: e.target.value } });
  const inp = (props) => <input {...props} disabled={!editable} className={`${inputCls} disabled:opacity-60`} />;

  const save = async () => {
    if (s.upi_options.some((o) => !o.label?.trim() || (o.upi_id || "").trim().length < 3)) return toast.error("Every UPI option needs a name and a valid UPI ID");
    try {
      await api.put("/admin/settings", { ...s, min_deposit: Number(s.min_deposit), min_withdraw: Number(s.min_withdraw) });
      setSavedLen(s.upi_options.length);
      toast.success("Settings saved — live for users now");
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="max-w-3xl space-y-4">
      <PageTitle sub={editable ? "Payment details users see on the deposit page" : "Read-only for your role"}>Payment Settings</PageTitle>
      {s.upi_options.map((o, i) => (
        <UpiCard key={i} o={o} i={i} saved={i < savedLen} editable={editable}
          onChange={(next) => setS({ ...s, upi_options: s.upi_options.map((x, j) => (j === i ? next : x)) })}
          onRemove={() => { setS({ ...s, upi_options: s.upi_options.filter((_, j) => j !== i) }); setSavedLen(0); }} />
      ))}
      {editable && (
        <button data-testid="settings-upi-add-button" onClick={() => setS({ ...s, upi_options: [...s.upi_options, { label: `Option ${s.upi_options.length + 1}`, upi_id: "", payee_name: "" }] })}
          className="flex items-center gap-2 rounded-sm border border-dashed border-rb-line px-4 py-2.5 text-xs font-semibold uppercase text-rb-muted hover:border-rb-gold hover:text-rb-gold transition-colors">
          <Plus className="h-4 w-4" /> Add UPI option
        </button>
      )}
      <Section title="Bank transfer">
        {[["account_name", "Account name"], ["bank_name", "Bank"], ["account_number", "Account number"], ["ifsc", "IFSC"]].map(([k, l]) => (
          <Field key={k} label={l}>{inp({ "data-testid": `settings-bank-${k}`, value: s.bank[k] || "", onChange: setPath("bank", k) })}</Field>
        ))}
      </Section>
      <Section title="Crypto">
        <Field label="Network">{inp({ "data-testid": "settings-crypto-network", value: s.crypto.network || "", onChange: setPath("crypto", "network") })}</Field>
        <Field label="Wallet address">{inp({ "data-testid": "settings-crypto-address", value: s.crypto.address || "", onChange: setPath("crypto", "address") })}</Field>
      </Section>
      <Section title="General">
        <Field label="Support WhatsApp number">{inp({ "data-testid": "settings-whatsapp", value: s.whatsapp_number, onChange: (e) => setS({ ...s, whatsapp_number: e.target.value }) })}</Field>
        <Field label="Android APK URL">{inp({ "data-testid": "settings-apk-url", value: s.apk_url, onChange: (e) => setS({ ...s, apk_url: e.target.value }), placeholder: "https://…/royalbet.apk" })}</Field>
        <Field label="Min deposit (₹)">{inp({ "data-testid": "settings-min-deposit", type: "number", value: s.min_deposit, onChange: (e) => setS({ ...s, min_deposit: e.target.value }) })}</Field>
        <Field label="Min withdrawal (₹)">{inp({ "data-testid": "settings-min-withdraw", type: "number", value: s.min_withdraw, onChange: (e) => setS({ ...s, min_withdraw: e.target.value }) })}</Field>
      </Section>
      {editable && <button data-testid="settings-save-button" onClick={save} className={`${goldBtn} max-w-xs`}>Save settings</button>}
      {editable && (
        <div className="rounded-md border border-rb-line bg-rb-panel p-4" data-testid="settings-source-download">
          <p className="font-display text-lg font-bold uppercase">Source code</p>
          <p className="mt-1 text-xs text-rb-muted">Download the latest app code (backend + frontend) as a ZIP. Includes your real .env secret keys — keep it private. Re-enter your admin password to continue.</p>
          <form onSubmit={download} className="mt-3 flex max-w-md flex-col gap-2 sm:flex-row" data-testid="settings-source-download-form">
          <input type="password" autoComplete="current-password" value={zipPw} onChange={(e) => setZipPw(e.target.value)}
            placeholder="Admin password" className={`${inputCls} flex-1`} data-testid="settings-source-password-input" />
          <button type="submit" data-testid="settings-download-source-button" disabled={downloading}
            className="flex items-center gap-2 rounded-sm border border-rb-gold px-4 py-2.5 text-sm font-bold uppercase text-rb-gold hover:bg-rb-gold/10 disabled:opacity-50 transition-colors">
            {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download source (.zip)
          </button>
          </form>
        </div>
      )}
    </div>
  );
}
