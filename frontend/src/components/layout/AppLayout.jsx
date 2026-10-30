import { Outlet } from "react-router-dom";
import Header from "@/components/layout/Header";
import BottomNav, { DesktopNav } from "@/components/layout/BottomNav";
import SportsSidebar from "@/components/layout/SportsSidebar";
import Footer from "@/components/layout/Footer";
import SupportWidget from "@/components/layout/SupportWidget";
import BetSlip from "@/components/betting/BetSlip";

export default function AppLayout() {
  return (
    <div className="min-h-screen bg-rb-bg">
      <Header />
      <DesktopNav />
      <div className="mx-auto flex max-w-[1500px]">
        <SportsSidebar />
        <main className="min-w-0 flex-1 px-3 py-4 sm:px-6">
          <Outlet />
        </main>
      </div>
      <Footer />
      <BetSlip />
      <SupportWidget />
      <BottomNav />
    </div>
  );
}
