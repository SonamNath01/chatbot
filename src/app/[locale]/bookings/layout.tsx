import { Toaster } from "@/components/ui/toast";
import "@/components/booking/booking.css";

export default function BookingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
