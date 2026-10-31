import { useState } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { api, errMsg, fmtDate } from "@/lib/api";
import { PageTitle } from "@/components/common";
import { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";

export function StakeSettings() {
  const { user, refresh } = useAuth();
  const [vals, setVals] = useState((user.stake_presets || []).map(String));
  const save = async () => {
    try {
      await api.put("/me/stakes", { stake_presets: vals.map(Number).filter(Boolean) });
      toast.success("Stake buttons updated");
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="mx-auto max-w-md">
      <PageTitle sub="Quick-stake buttons shown on your bet slip">Stake Settings</PageTitle>
      <div className="grid grid-cols-2 gap-3 rounded-md border border-rb-line bg-rb-panel p-4">
        {vals.map((v, i) => (
          <input key={i} data-testid={`stake-input-${i}`} type="number" className={`${inputCls} font-mono`} value={v}
            onChange={(e) => setVals(vals.map((x, j) => (j === i ? e.target.value : x)))} />
        ))}
      </div>
      <button data-testid="stake-save-button" onClick={save} className={`${goldBtn} mt-4`}>Save stakes</button>
    </div>
  );
}

export function ChangePassword() {
  const [f, setF] = useState({ old_password: "", new_password: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (f.new_password !== f.confirm) return toast.error("Passwords do not match");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/change-password", { old_password: f.old_password, new_password: f.new_password });
      localStorage.setItem("rb_token", data.token);
      toast.success("Password changed. Other devices have been signed out.");
      setF({ old_password: "", new_password: "", confirm: "" });
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy(false);
  };
  return (
    <div className="mx-auto max-w-md">
      <PageTitle>Change Password</PageTitle>
      <form onSubmit={submit} className="space-y-3 rounded-md border border-rb-line bg-rb-panel p-4" data-testid="change-password-form">
        {[["old_password", "Current password"], ["new_password", "New password"], ["confirm", "Confirm new password"]].map(([k, l]) => (
          <Field key={k} label={l}>
            <input data-testid={`change-password-${k.replace("_", "-")}-input`} type="password" className={inputCls} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} required minLength={k === "old_password" ? 1 : 6} />
          </Field>
        ))}
        <button data-testid="change-password-submit-button" disabled={busy} className={goldBtn}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Update password</button>
      </form>
    </div>
  );
}

export function Profile() {
  const { user } = useAuth();
  const rows = [["Username", user.username], ["Email", user.email || "-"], ["WhatsApp", user.phone || "-"], ["Campaign code", user.campaign_code || "-"],
    ["Account type", user.is_demo ? "Demo" : "Real"], ["Member since", fmtDate(user.created_at)]];
  return (
    <div className="mx-auto max-w-md">
      <PageTitle>My Profile</PageTitle>
      <div className="divide-y divide-rb-line rounded-md border border-rb-line bg-rb-panel" data-testid="profile-details">
        {rows.map(([l, v]) => (
          <div key={l} className="flex justify-between px-4 py-3 text-sm"><span className="text-rb-muted">{l}</span><span className="font-medium">{v}</span></div>
        ))}
      </div>
    </div>
  );
}
