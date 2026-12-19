import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckinScanner } from "@/components/admin/checkin-scanner";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";

export const metadata: Metadata = { title: "Check-in" };

export default function CheckinPage() {
  return (
    <>
      <PageHeader
        eyebrow="Box office · Door"
        title="Check-in"
        description="Scan the QR on a guest's e-ticket, or type the booking code if their screen is cracked."
      />
      <Suspense
        fallback={<Skeleton className="mt-6 aspect-[4/5] w-full max-w-[560px] sm:aspect-[4/3]" />}
      >
        <Gate />
      </Suspense>
    </>
  );
}

async function Gate() {
  const { allowed } = await pageStaffWith("checkin");
  return allowed ? <CheckinScanner /> : <Denied what="check-in" />;
}
