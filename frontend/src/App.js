import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/context/AuthContext";
import { OddsProvider } from "@/context/OddsContext";
import AppLayout from "@/components/layout/AppLayout";
import RequireUser from "@/components/RequireUser";
import Home from "@/pages/Home";
import Sportsbook from "@/pages/Sportsbook";
import InPlay from "@/pages/InPlay";
import Casino from "@/pages/Casino";
import Preferences from "@/pages/Preferences";
import Reports from "@/pages/Reports";
import { StakeSettings, ChangePassword, Profile } from "@/pages/AccountPages";
import Deposit from "@/pages/wallet/Deposit";
import Withdraw from "@/pages/wallet/Withdraw";
import Login from "@/pages/auth/Login";
import Register from "@/pages/auth/Register";
import ForgotPassword from "@/pages/auth/ForgotPassword";
import { AdminProvider } from "@/admin/AdminContext";
import AdminLogin from "@/admin/AdminLogin";
import AdminLayout from "@/admin/AdminLayout";
import Overview from "@/admin/Overview";
import Deposits from "@/admin/Deposits";
import Withdrawals from "@/admin/Withdrawals";
import UsersPage from "@/admin/UsersPage";
import Markets from "@/admin/Markets";
import Fancy from "@/admin/Fancy";
import Logs from "@/admin/Logs";
import Staff from "@/admin/Staff";
import Settings from "@/admin/Settings";

const U = (el, real) => <RequireUser real={real}>{el}</RequireUser>;

function AdminApp() {
  return (
    <AdminProvider>
      <Routes>
        <Route path="login" element={<AdminLogin />} />
        <Route element={<AdminLayout />}>
          <Route index element={<Overview />} />
          <Route path="deposits" element={<Deposits />} />
          <Route path="withdrawals" element={<Withdrawals />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="markets" element={<Markets />} />
          <Route path="fancy" element={<Fancy />} />
          <Route path="logs" element={<Logs />} />
          <Route path="staff" element={<Staff />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
    </AdminProvider>
  );
}

export default function App() {
  return (
    <div className="App dark">
      <BrowserRouter>
        <AuthProvider>
          <OddsProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/admin/*" element={<AdminApp />} />
              <Route element={<AppLayout />}>
                <Route index element={<Home />} />
                <Route path="/sportsbook" element={<Navigate to="/sportsbook/cricket" replace />} />
                <Route path="/sportsbook/:sport" element={<Sportsbook />} />
                <Route path="/inplay" element={<InPlay />} />
                <Route path="/casino" element={<Casino />} />
                <Route path="/preferences" element={U(<Preferences />)} />
                <Route path="/preferences/stakes" element={U(<StakeSettings />)} />
                <Route path="/preferences/password" element={U(<ChangePassword />)} />
                <Route path="/preferences/profile" element={U(<Profile />)} />
                <Route path="/reports/:kind" element={U(<Reports />)} />
                <Route path="/wallet/deposit" element={U(<Deposit />, true)} />
                <Route path="/wallet/withdraw" element={U(<Withdraw />, true)} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </OddsProvider>
        </AuthProvider>
      </BrowserRouter>
      <Toaster theme="dark" position="top-center" richColors />
    </div>
  );
}
