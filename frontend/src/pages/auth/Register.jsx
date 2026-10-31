import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import AuthShell, { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";
import { api, errMsg } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function Register() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ username: "", email: "", password: "", campaign_code: "", phone: "", otp: "" });
  const [sent, setSent] = useState(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState("");
  const set = (k) => (e) => {
    setForm({ ...form, [k]: e.target.value });
    if (k === "email" && sent && e.target.value.trim() !== sent) {
      setSent(null);
      setCooldown(0);
    }
  };

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendOtp = async () => {
    setBusy("otp");
    try {
      await api.post("/auth/otp/send", { email: form.email.trim(), purpose: "register" });
      setSent(form.email.trim());
      setCooldown(60);
      toast.success("Verification code sent to your email");
    } catch (e) {
      toast.error(errMsg(e));
    }
    setBusy("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy("reg");
    try {
      const { data } = await api.post("/auth/register", { ...form, email: form.email.trim(), phone: form.phone.replace(/\s/g, "") });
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
        <Field label="Email address">
          <div className="flex gap-2">
            <input data-testid="register-email-input" type="email" className={inputCls} value={form.email} onChange={set("email")} placeholder="you@example.com" required />
            <button type="button" data-testid="register-send-otp-button" onClick={sendOtp} disabled={busy === "otp" || cooldown > 0 || !form.email}
              className="shrink-0 rounded-sm border border-rb-gold px-3 text-xs font-bold uppercase text-rb-gold hover:bg-rb-gold/10 disabled:opacity-50 transition-colors">
              {busy === "otp" ? <Loader2 className="h-4 w-4 animate-spin" /> : cooldown > 0 ? `${cooldown}s` : sent ? "Resend" : "Send code"}
            </button>
          </div>
        </Field>
        {sent && (
          <div className="rounded-sm border border-[#2EA043]/40 bg-[#2EA043]/10 p-3 text-xs" data-testid="register-otp-sent-notice">
            <p className="flex items-center gap-1.5 font-semibold text-[#3FB950]"><MailCheck className="h-4 w-4" /> Code sent to {sent}</p>
            <p className="mt-1 text-rb-muted">Check your inbox (and spam folder). The code is valid for 10 minutes.</p>
          </div>
        )}
        <Field label="Email code">
          <input data-testid="register-otp-input" inputMode="numeric" className={`${inputCls} font-mono tracking-[0.5em]`} value={form.otp} onChange={set("otp")} maxLength={6} placeholder="••••••" required />
        </Field>
        <Field label="WhatsApp number (optional)">
          <input data-testid="register-phone-input" className={inputCls} value={form.phone} onChange={set("phone")} placeholder="+919876543210" />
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
