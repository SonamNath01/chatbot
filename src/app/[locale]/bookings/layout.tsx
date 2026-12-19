import { Toaster } from "@/components/ui/toast";

export default function BookingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <Toaster />
    </>
  );
}
