import "@/components/booking/booking.css";
import "./account.css";

/** Page frame shared by My Max, gift cards, Max Club, Max Pass and referrals. */
export function AccountShell({ children, bare }: { children: React.ReactNode; bare?: boolean }) {
  return (
    <div className="bk-page pt-[60px] lg:pt-[68px]">
      <main id="main" className={bare ? undefined : "bk-wrap"}>
        {children}
      </main>
    </div>
  );
}
