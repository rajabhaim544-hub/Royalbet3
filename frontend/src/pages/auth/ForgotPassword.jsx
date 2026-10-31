import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import AuthShell, { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";
import { api, errMsg } from "@/lib/api";

export default function ForgotPassword() {
  const nav = useNavigate();
  const [f, setF] = useState({ email: "", otp: "", new_password: "", confirm: "" });
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState("");
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async (e) => {
    e?.preventDefault();
    setBusy("send");
    try {
      await api.post("/auth/otp/send", { email: f.email.trim(), purpose: "reset" });
      setSent(true);
      setCooldown(60);
      toast.success("If this email is registered, a reset code is on its way");
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy("");
  };

  const reset = async (e) => {
    e.preventDefault();
    if (f.new_password !== f.confirm) return toast.error("Passwords do not match");
    setBusy("reset");
    try {
      await api.post("/auth/password/reset", { email: f.email.trim(), otp: f.otp, new_password: f.new_password });
      toast.success("Password updated. Please login.");
      nav("/login");
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy("");
  };

  return (
    <AuthShell title="Reset password" sub="We'll email you a 6-digit code.">
      {!sent ? (
        <form onSubmit={send} className="space-y-4" data-testid="forgot-email-form">
          <Field label="Registered email">
            <input data-testid="forgot-email-input" type="email" className={inputCls} value={f.email} onChange={set("email")} required />
          </Field>
          <button data-testid="forgot-send-code-button" disabled={!!busy} className={goldBtn}>{busy === "send" && <Loader2 className="h-4 w-4 animate-spin" />} Send reset code</button>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-4" data-testid="forgot-reset-form">
          <p className="flex items-center gap-1.5 rounded-sm border border-[#2EA043]/40 bg-[#2EA043]/10 p-3 text-xs text-[#3FB950]"><MailCheck className="h-4 w-4" /> If {f.email} is registered, a 6-digit code has been sent to it.</p>
          <Field label="Email code">
            <input data-testid="forgot-otp-input" inputMode="numeric" maxLength={6} className={`${inputCls} font-mono tracking-[0.5em]`} value={f.otp} onChange={set("otp")} required />
          </Field>
          <Field label="New password">
            <input data-testid="forgot-new-password-input" type="password" minLength={6} className={inputCls} value={f.new_password} onChange={set("new_password")} required />
          </Field>
          <Field label="Confirm new password">
            <input data-testid="forgot-confirm-password-input" type="password" minLength={6} className={inputCls} value={f.confirm} onChange={set("confirm")} required />
          </Field>
          <button data-testid="forgot-reset-submit-button" disabled={!!busy} className={goldBtn}>{busy === "reset" && <Loader2 className="h-4 w-4 animate-spin" />} Set new password</button>
          <button type="button" data-testid="forgot-resend-button" disabled={cooldown > 0 || !!busy} onClick={send} className="w-full text-xs text-rb-muted hover:text-rb-gold disabled:opacity-50">
            {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
          </button>
        </form>
      )}
      <p className="mt-4 text-center text-sm text-rb-muted">
        Remembered it? <Link to="/login" data-testid="forgot-login-link" className="font-semibold text-rb-gold hover:underline">Sign in</Link>
      </p>
    </AuthShell>
  );
}
