import type { Metadata } from "next";
import { Suspense } from "react";
import { NoticesEditor } from "@/components/admin/notices-editor";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import type { Notice } from "@/lib/admin/site-settings";
import { getSetting } from "@/lib/settings";
import { can } from "@/lib/staff";
import { istDateKey } from "@/lib/time";

export const metadata: Metadata = { title: "Notices" };

export default function NoticesPage() {
  return (
    <>
      <PageHeader
        eyebrow="Site"
        title="Holiday notices"
        description="A strip across the top of every page between two dates: closures, special hours, festival shows. Opening hours per cinema live under Cinemas & screens."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="notices" />;
  const { items } = await getSetting<{ items: Notice[] }>("notices", { items: [] });
  return (
    <NoticesEditor value={items} canWrite={can(staff.role, "catalog.write")} today={istDateKey()} />
  );
}
