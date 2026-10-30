import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { api, errMsg } from "@/lib/api";
import { useAdmin } from "@/admin/AdminContext";
import { Logo } from "@/components/layout/Header";
import { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";

export default function AdminLogin() {
  const { admin, signIn } = useAdmin();
  const nav = useNavigate();
  const [f, setF] = useState({ username: "", password: "" });
  const [busy, setBusy] = useState(false);
  if (admin) return <Navigate to="/admin" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post("/admin/auth/login", f);
      signIn(data.token, data.admin);
      nav("/admin");
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy(false);
  };

  return (
    <div className="grid min-h-screen place-items-center bg-rb-bg px-4">
      <form onSubmit={submit} className="rise w-full max-w-sm space-y-4 rounded-lg border border-rb-line bg-rb-panel p-6" data-testid="admin-login-form">
        <Logo to="/admin/login" />
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-extrabold uppercase"><ShieldCheck className="h-6 w-6 text-rb-gold" /> Control Room</h1>
          <p className="text-xs text-rb-muted">Staff access only. All actions are audit-logged.</p>
        </div>
        <Field label="Username"><input data-testid="admin-login-username-input" className={inputCls} value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required /></Field>
        <Field label="Password"><input data-testid="admin-login-password-input" type="password" className={inputCls} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></Field>
        <button data-testid="admin-login-submit-button" disabled={busy} className={goldBtn}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Sign in</button>
      </form>
    </div>
  );
}
