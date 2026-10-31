import { useRef, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Loader2, Trash2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { api, BACKEND_URL, errMsg } from "@/lib/api";
import { btn } from "@/admin/ui";
import { Field, inputCls } from "@/pages/auth/AuthShell";

export default function UpiCard({ o, i, saved, editable, onChange, onRemove }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => onChange({ ...o, [k]: e.target.value });
  const inp = (k, testid, extra = {}) => (
    <input data-testid={testid} disabled={!editable} className={`${inputCls} disabled:opacity-60`} value={o[k] || ""} onChange={set(k)} {...extra} />
  );

  const upload = async (file) => {
    if (!file) return;
    setBusy(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const { data } = await api.post(`/admin/settings/upi-qr/${i}`, fd);
      onChange({ ...o, qr_path: data.qr_path, qr_version: data.qr_version, qr_type: file.type });
      toast.success("QR uploaded — users see it now");
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
    fileRef.current.value = "";
  };
  const removeQr = async () => {
    try {
      await api.delete(`/admin/settings/upi-qr/${i}`);
      onChange({ ...o, qr_path: null, qr_version: null });
      toast.success("Custom QR removed — auto QR from UPI ID will be shown");
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="rounded-md border border-rb-line bg-rb-panel p-4" data-testid={`settings-upi-card-${i}`}>
      <div className="mb-3 flex items-center justify-between">
        <p className="font-display text-lg font-bold uppercase">UPI {o.label || `Option ${i + 1}`}</p>
        {editable && <button data-testid={`settings-upi-${i}-remove`} onClick={onRemove} className="text-rb-muted hover:text-[#F85149]" title="Remove this UPI option"><Trash2 className="h-4 w-4" /></button>}
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_170px]">
        <div className="grid gap-3">
          <Field label="Option name">{inp("label", `settings-upi-${i}-label`, { maxLength: 30, placeholder: "Option 1" })}</Field>
          <Field label="UPI ID">{inp("upi_id", `settings-upi-${i}-id`, { placeholder: "name@bank" })}</Field>
          <Field label="Payee name">{inp("payee_name", `settings-upi-${i}-payee`)}</Field>
        </div>
        <div className="flex flex-col items-center gap-2">
          <div className="rounded-md bg-white p-2" data-testid={`settings-upi-${i}-qr-preview`}>
            {o.qr_path && o.qr_version
              ? <img src={`${BACKEND_URL}/api/upi-qr/${i}?v=${encodeURIComponent(o.qr_version)}`} alt="UPI QR" className="h-36 w-36 object-contain" />
              : <QRCodeSVG value={`upi://pay?pa=${o.upi_id || "-"}&pn=${encodeURIComponent(o.payee_name || "Royalbet")}&cu=INR`} size={144} />}
          </div>
          <p className="text-[10px] uppercase tracking-wider text-rb-muted">{o.qr_path ? "Uploaded QR" : "Auto QR from UPI ID"}</p>
          {editable && (
            saved ? (
              <div className="flex gap-1.5">
                <button data-testid={`settings-upi-${i}-upload-qr`} disabled={busy} onClick={() => fileRef.current.click()} className={`${btn.ghost} flex items-center gap-1`}>
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} {o.qr_path ? "Change QR" : "Upload QR"}
                </button>
                {o.qr_path && <button data-testid={`settings-upi-${i}-remove-qr`} onClick={removeQr} className={btn.ghost} title="Remove uploaded QR"><X className="h-3.5 w-3.5" /></button>}
                <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" data-testid={`settings-upi-${i}-qr-input`} onChange={(e) => upload(e.target.files[0])} />
              </div>
            ) : <p className="text-center text-[10px] text-[#D29922]">Save settings first to upload a QR</p>
          )}
        </div>
      </div>
    </div>
  );
}
