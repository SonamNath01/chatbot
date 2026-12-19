import { HouseLights } from "@/components/booking/house-lights";
import { Toaster } from "@/components/ui/toast";
import "@/components/booking/booking.css";

export default function BookLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <HouseLights />
      {children}
      <Toaster className="bottom-[calc(6.5rem+env(safe-area-inset-bottom))] lg:bottom-4" />
    </>
  );
}
