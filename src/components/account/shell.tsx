import { Toaster } from "@/components/ui/toast";
import "@/components/booking/booking.css";
import "./account.css";

/** Page frame shared by My Max, gift cards, Max Club, Max Pass and referrals. */
export function AccountShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="bk-page pt-[60px] lg:pt-[68px]">
      <main id="main" className="bk-wrap">
        {children}
      </main>
      <Toaster />
    </div>
  );
}
