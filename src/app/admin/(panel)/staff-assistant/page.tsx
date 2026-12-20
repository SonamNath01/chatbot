import type { Metadata } from "next";
import { Suspense } from "react";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { StaffAsk } from "./ask";

export const metadata: Metadata = { title: "Staff assistant" };

export default function StaffAssistantPage() {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title="Staff assistant"
        description="Ask Maxi about policies and procedures while you help a customer."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[320px]" />}>
        <Gate />
      </Suspense>
    </>
  );
}

async function Gate() {
  const { allowed } = await pageStaffWith("inbox");
  return allowed ? <StaffAsk /> : <Denied what="the staff assistant" />;
}
