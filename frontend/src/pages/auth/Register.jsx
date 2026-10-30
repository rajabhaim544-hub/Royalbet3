import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, MessageCircle, Smartphone, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import AuthShell, { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";
import { api, errMsg } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function Register() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ username: "", password: "", campaign_code: "", phone: "+91", otp: "" });
  const [channel, setChannel] = useState("whatsapp");
  const [sent, setSent] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendOtp = async () => {
    setBusy("otp");
    try {
      const { data } = await api.post("/auth/otp/send", { phone: form.phone.replace(/\s/g, ""), channel });
      setSent(data);
      setCooldown(45);
      toast.success(`OTP sent via ${channel === "whatsapp" ? "WhatsApp" : "SMS"}`);
    } catch (e) {
      toast.error(errMsg(e));
    }
    setBusy("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy("reg");
    try {
      const { data } = await api.post("/auth/register", { ...form, phone: form.phone.replace(/\s/g, "") });
      signIn(data.token, data.user);
      toast.success("Account created. Welcome to Royalbet!");
      nav("/wallet/deposit");
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy("");
  };

  return (
    <AuthShell title="Sign up" sub="Create your account in under a minute.">
      <form onSubmit={submit} className="space-y-4" data-testid="register-form">
        <Field label="Username">
          <input data-testid="register-username-input" className={inputCls} value={form.username} onChange={set("username")} placeholder="4-20 letters / numbers" required />
        </Field>
        <Field label="Password">
          <input data-testid="register-password-input" type="password" className={inputCls} value={form.password} onChange={set("password")} placeholder="Min 6 characters" required minLength={6} />
        </Field>
        <Field label="Campaign code (optional)">
          <input data-testid="register-campaign-input" className={inputCls} value={form.campaign_code} onChange={set("campaign_code")} placeholder="e.g. IPL500" />
        </Field>
        <Field label="Phone / WhatsApp number">
          <div className="flex gap-2">
            <input data-testid="register-phone-input" className={inputCls} value={form.phone} onChange={set("phone")} placeholder="+919876543210" required />
            <button type="button" data-testid="register-send-otp-button" onClick={sendOtp} disabled={busy === "otp" || cooldown > 0}
              className="shrink-0 rounded-sm border border-rb-gold px-3 text-xs font-bold uppercase text-rb-gold hover:bg-rb-gold/10 disabled:opacity-50 transition-colors">
              {busy === "otp" ? <Loader2 className="h-4 w-4 animate-spin" /> : cooldown > 0 ? `${cooldown}s` : sent ? "Resend" : "Send OTP"}
            </button>
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-2" data-testid="register-otp-channel">
          {[["whatsapp", "WhatsApp", MessageCircle], ["sms", "SMS", Smartphone]].map(([k, l, Icon]) => (
            <button type="button" key={k} data-testid={`register-channel-${k}`} onClick={() => setChannel(k)}
              className={`flex items-center justify-center gap-2 rounded-sm border py-2 text-xs font-semibold transition-colors ${channel === k ? "border-rb-gold bg-rb-gold/10 text-rb-gold" : "border-rb-line text-rb-muted"}`}>
              <Icon className="h-4 w-4" /> {l}
            </button>
          ))}
        </div>
        {sent && (
          <div className="rounded-sm border border-[#2EA043]/40 bg-[#2EA043]/10 p-3 text-xs" data-testid="register-otp-sent-notice">
            <p className="flex items-center gap-1.5 font-semibold text-[#3FB950]"><CheckCircle2 className="h-4 w-4" /> Code sent to {form.phone}</p>
            {sent.mode === "test" && (
              <p className="mt-1 text-rb-muted">Test mode (SMS service not connected yet). Your code: <b className="font-mono text-white" data-testid="register-test-otp">{sent.test_code}</b></p>
            )}
          </div>
        )}
        <Field label="OTP">
          <input data-testid="register-otp-input" className={`${inputCls} font-mono tracking-[0.5em]`} value={form.otp} onChange={set("otp")} maxLength={6} placeholder="••••••" required />
        </Field>
        <label className="flex items-start gap-2 text-[11px] text-rb-muted">
          <input type="checkbox" required data-testid="register-age-checkbox" className="mt-0.5 accent-[#E5B842]" />
          I confirm I am 18 years or older and accept the terms & responsible gambling policy.
        </label>
        <button data-testid="register-submit-button" disabled={busy === "reg" || !sent} className={goldBtn}>
          {busy === "reg" && <Loader2 className="h-4 w-4 animate-spin" />} Create account
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-rb-muted">
        Already registered? <Link to="/login" data-testid="register-login-link" className="font-semibold text-rb-gold hover:underline">Sign in</Link>
      </p>
    </AuthShell>
  );
}
