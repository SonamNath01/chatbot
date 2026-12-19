import type { Metadata } from "next";
import { Suspense } from "react";
import { PolicyEditor } from "@/components/admin/policy-editor";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { getCancellationPolicy } from "@/lib/settings";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Cancellation policy" };

export default function PolicyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Commerce"
        title="Cancellation policy"
        description="How much a guest gets back, by how close to the show they cancel. The site, the assistant and the box office all quote from this."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[520px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return <Denied what="the cancellation policy" />;
  return (
    <PolicyEditor
      policy={await getCancellationPolicy()}
      canWrite={can(staff.role, "policy.write")}
    />
  );
}
