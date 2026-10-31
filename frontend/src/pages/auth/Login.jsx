import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2, PlayCircle } from "lucide-react";
import { toast } from "sonner";
import AuthShell, { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";
import { api, errMsg } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

export default function Login() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ username: "", password: "" });
  const [busy, setBusy] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setBusy("login");
    try {
      const { data } = await api.post("/auth/login", form);
      signIn(data.token, data.user);
      toast.success(`Welcome back, ${data.user.username}`);
      nav("/");
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy("");
  };

  const demo = async () => {
    setBusy("demo");
    try {
      const { data } = await api.post("/auth/demo");
      signIn(data.token, data.user);
      toast.success("Demo account ready with ₹10,000 practice balance");
      nav("/");
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy("");
  };

  return (
    <AuthShell title="Sign in" sub="Login with your username or email and password.">
      <form onSubmit={submit} className="space-y-4" data-testid="login-form">
        <Field label="Username or email">
          <input data-testid="login-username-input" className={inputCls} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </Field>
        <Field label="Password">
          <input data-testid="login-password-input" type="password" className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required autoComplete="current-password" />
        </Field>
        <div className="-mt-2 text-right">
          <Link to="/forgot-password" data-testid="login-forgot-password-link" className="text-xs text-rb-muted hover:text-rb-gold">Forgot password?</Link>
        </div>
        <button data-testid="login-submit-button" disabled={!!busy} className={goldBtn}>
          {busy === "login" && <Loader2 className="h-4 w-4 animate-spin" />} Login
        </button>
      </form>
      <button data-testid="login-demo-button" onClick={demo} disabled={!!busy}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-sm border border-rb-gold/60 py-3 text-sm font-bold uppercase text-rb-gold hover:bg-rb-gold/10 transition-colors disabled:opacity-50">
        {busy === "demo" ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />} Demo login
      </button>
      <p className="mt-4 text-center text-sm text-rb-muted">
        New here? <Link to="/register" data-testid="login-register-link" className="font-semibold text-rb-gold hover:underline">Create an account</Link>
      </p>
    </AuthShell>
  );
}
