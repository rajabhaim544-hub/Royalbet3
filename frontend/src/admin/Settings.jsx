import { useEffect, useState } from "react";
import { toast } from "sonner";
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
  useEffect(() => { api.get("/admin/settings").then((r) => setS(r.data)); }, []);
  if (!s) return null;

  const setPath = (group, key) => (e) => setS({ ...s, [group]: { ...s[group], [key]: e.target.value } });
  const setUpi = (i, key) => (e) => setS({ ...s, upi_options: s.upi_options.map((o, j) => (j === i ? { ...o, [key]: e.target.value } : o)) });
  const inp = (props) => <input {...props} disabled={!editable} className={`${inputCls} disabled:opacity-60`} />;

  const save = async () => {
    try {
      await api.put("/admin/settings", { ...s, min_deposit: Number(s.min_deposit), min_withdraw: Number(s.min_withdraw) });
      toast.success("Settings saved — live for users now");
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="max-w-3xl space-y-4">
      <PageTitle sub={editable ? "Payment details users see on the deposit page" : "Read-only for your role"}>Payment Settings</PageTitle>
      {s.upi_options.map((o, i) => (
        <Section key={i} title={`UPI ${o.label}`}>
          <Field label="UPI ID">{inp({ "data-testid": `settings-upi-${i}-id`, value: o.upi_id, onChange: setUpi(i, "upi_id") })}</Field>
          <Field label="Payee name">{inp({ "data-testid": `settings-upi-${i}-payee`, value: o.payee_name, onChange: setUpi(i, "payee_name") })}</Field>
        </Section>
      ))}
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
    </div>
  );
}
