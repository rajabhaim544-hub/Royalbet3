import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";

export default function RequireUser({ children, real = false }) {
  const { user, ready } = useAuth();
  if (!ready) return <div className="p-10 text-center text-sm text-rb-muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (real && user.is_demo)
    return (
      <div className="mx-auto max-w-md rounded-md border border-rb-line bg-rb-panel p-8 text-center" data-testid="demo-blocked-notice">
        <p className="font-display text-2xl font-bold uppercase">Demo account</p>
        <p className="mt-2 text-sm text-rb-muted">Deposits and withdrawals need a real account. Register with your phone number to continue.</p>
        <Link to="/register" className="mt-5 inline-block rounded-sm bg-rb-gold px-5 py-2.5 text-sm font-bold uppercase text-rb-bg">Register now</Link>
      </div>
    );
  return children;
}
