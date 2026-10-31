import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy, Upload, Landmark, Bitcoin, QrCode, MessageCircle, Loader2, ImageIcon } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { api, BACKEND_URL, copyText, errMsg } from "@/lib/api";
import { PageTitle } from "@/components/common";
import { Field, goldBtn, inputCls } from "@/pages/auth/AuthShell";
import { waLink } from "@/components/layout/SupportWidget";

const METHODS = [
  { key: "upi", label: "UPI", icon: QrCode },
  { key: "bank", label: "Bank", icon: Landmark },
  { key: "crypto", label: "Crypto", icon: Bitcoin },
  { key: "whatsapp", label: "WhatsApp", icon: MessageCircle },
];
const QUICK = [500, 1000, 2000, 5000, 10000, 25000];

const CopyRow = ({ label, value, testid }) => (
  <div className="flex items-center justify-between gap-2 border-b border-rb-line py-2 last:border-0">
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-wider text-rb-muted">{label}</p>
      <p className="truncate font-mono text-sm">{value || "-"}</p>
    </div>
    <button type="button" data-testid={testid} onClick={async () => (await copyText(value)) && toast.success(`${label} copied`)}
      className="flex shrink-0 items-center gap-1 rounded-sm border border-rb-line px-2 py-1 text-[11px] hover:border-rb-gold transition-colors">
      <Copy className="h-3.5 w-3.5" /> Copy
    </button>
  </div>
);

function PayDetails({ method, upiIdx, setUpiIdx, amount, config }) {
  if (method === "upi") {
    const opts = config.upi_options || [];
    const opt = opts[upiIdx] || {};
    const uri = `upi://pay?pa=${opt.upi_id}&pn=${encodeURIComponent(opt.payee_name || "Royalbet")}${amount ? `&am=${amount}` : ""}&cu=INR`;
    return (
      <div>
        <div className="mb-3 grid grid-cols-2 gap-2">
          {opts.map((o, i) => (
            <button type="button" key={o.label} data-testid={`deposit-upi-option-${i + 1}`} onClick={() => setUpiIdx(i)}
              className={`rounded-sm border py-2 text-xs font-semibold transition-colors ${upiIdx === i ? "border-rb-gold bg-rb-gold/10 text-rb-gold" : "border-rb-line text-rb-muted"}`}>{o.label}</button>
          ))}
        </div>
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
          <div className="rounded-md bg-white p-3" data-testid="deposit-upi-qr">
            {opt.qr_url ? <img src={`${BACKEND_URL}${opt.qr_url}`} alt={`${opt.label} QR`} className="h-[148px] w-[148px] object-contain" data-testid="deposit-upi-qr-image" /> : <QRCodeSVG value={uri} size={148} />}
          </div>
          <div className="w-full flex-1">
            <CopyRow label="UPI ID" value={opt.upi_id} testid="deposit-copy-upi-button" />
            <CopyRow label="Payee" value={opt.payee_name} testid="deposit-copy-payee-button" />
            <p className="mt-2 text-[11px] text-rb-muted">Scan with any UPI app (GPay, PhonePe, Paytm), pay, then enter the 12-digit UTR below.</p>
          </div>
        </div>
      </div>
    );
  }
  if (method === "bank") {
    const b = config.bank || {};
    return (
      <div>
        <CopyRow label="Account name" value={b.account_name} testid="deposit-copy-bank-name" />
        <CopyRow label="Bank" value={b.bank_name} testid="deposit-copy-bank-bank" />
        <CopyRow label="Account number" value={b.account_number} testid="deposit-copy-bank-account" />
        <CopyRow label="IFSC" value={b.ifsc} testid="deposit-copy-bank-ifsc" />
      </div>
    );
  }
  if (method === "crypto") {
    const c = config.crypto || {};
    return (
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
        <div className="rounded-md bg-white p-3"><QRCodeSVG value={c.address || "-"} size={128} /></div>
        <div className="w-full flex-1">
          <CopyRow label="Network" value={c.network} testid="deposit-copy-crypto-network" />
          <CopyRow label="Wallet address" value={c.address} testid="deposit-copy-crypto-address" />
          <p className="mt-2 text-[11px] text-[#D29922]">Send only on the network shown. Wrong network = lost funds.</p>
        </div>
      </div>
    );
  }
  return <p className="text-sm text-rb-muted">Submit the amount below — we'll log your request and open WhatsApp so our team can share payment details and credit you instantly.</p>;
}

export default function Deposit() {
  const { config, user } = useAuth();
  const nav = useNavigate();
  const [method, setMethod] = useState("upi");
  const [upiIdx, setUpiIdx] = useState(0);
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [bonus, setBonus] = useState("none");
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!config) return null;

  const refLabel = method === "crypto" ? "Transaction hash" : method === "bank" ? "Bank reference / UTR" : "UTR / Reference ID";

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const fd = new FormData();
    fd.append("method", method === "upi" ? `upi_${upiIdx + 1}` : method);
    fd.append("amount", amount);
    fd.append("reference", reference);
    fd.append("bonus_type", bonus);
    if (file) fd.append("receipt", file);
    try {
      await api.post("/wallet/deposit", fd);
      toast.success("Deposit request submitted. It will be credited after verification.");
      if (method === "whatsapp") window.open(waLink(config.whatsapp_number, `Hi, I want to deposit ₹${amount}. Username: ${user.username}`), "_blank");
      nav("/reports/deposits");
    } catch (err) {
      toast.error(errMsg(err));
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle sub={`Minimum deposit ₹${config.min_deposit}`}>Deposit</PageTitle>
      <div className="grid grid-cols-4 gap-2" data-testid="deposit-method-tabs">
        {METHODS.map(({ key, label, icon: Icon }) => (
          <button key={key} data-testid={`deposit-method-${key}`} onClick={() => setMethod(key)}
            className={`flex flex-col items-center gap-1 rounded-sm border py-3 text-xs font-semibold transition-colors ${method === key ? "border-rb-gold bg-rb-gold/10 text-rb-gold" : "border-rb-line bg-rb-panel text-rb-muted hover:text-white"}`}>
            <Icon className="h-5 w-5" /> {label}
          </button>
        ))}
      </div>
      <div className="mt-4 rounded-md border border-rb-line bg-rb-panel p-4">
        <PayDetails method={method} upiIdx={upiIdx} setUpiIdx={setUpiIdx} amount={amount} config={config} />
      </div>
      <form onSubmit={submit} className="mt-4 space-y-4 rounded-md border border-rb-line bg-rb-panel p-4" data-testid="deposit-form">
        <Field label="Amount (₹)">
          <input data-testid="deposit-amount-input" type="number" className={`${inputCls} font-mono`} value={amount} onChange={(e) => setAmount(e.target.value)} required min={config.min_deposit} />
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {QUICK.map((q) => (
            <button type="button" key={q} data-testid={`deposit-quick-${q}`} onClick={() => setAmount(String(q))} className="rounded-sm border border-rb-line bg-rb-card px-3 py-1 font-mono text-xs hover:border-rb-gold transition-colors">₹{q}</button>
          ))}
        </div>
        <Field label="Bonus type">
          <select data-testid="deposit-bonus-select" className={inputCls} value={bonus} onChange={(e) => setBonus(e.target.value)}>
            {config.bonus_types.map((b) => <option key={b.key} value={b.key}>{b.label}</option>)}
          </select>
        </Field>
        {method !== "whatsapp" && (
          <>
            <Field label={refLabel}>
              <input data-testid="deposit-reference-input" className={`${inputCls} font-mono`} value={reference} onChange={(e) => setReference(e.target.value)} required minLength={6} />
            </Field>
            <Field label="Payment receipt (screenshot)">
              <label className="flex cursor-pointer items-center gap-3 rounded-sm border border-dashed border-rb-line bg-rb-bg px-3 py-3 text-xs text-rb-muted hover:border-rb-gold transition-colors">
                {file ? <ImageIcon className="h-5 w-5 text-rb-gold" /> : <Upload className="h-5 w-5" />}
                <span className="truncate" data-testid="deposit-receipt-filename">{file ? file.name : "Upload JPG / PNG (max 5 MB)"}</span>
                <input data-testid="deposit-receipt-input" type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setFile(e.target.files[0] || null)} />
              </label>
            </Field>
          </>
        )}
        <button data-testid="deposit-submit-button" disabled={busy} className={goldBtn}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {method === "whatsapp" ? "Request via WhatsApp" : "Submit deposit"}
        </button>
      </form>
    </div>
  );
}
