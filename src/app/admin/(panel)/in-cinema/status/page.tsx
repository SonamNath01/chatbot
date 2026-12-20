import type { Metadata } from "next";
import { Suspense } from "react";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { getIncident } from "@/components/site/extras";
import { pageStaffWith } from "@/lib/admin/guard";
import { can } from "@/lib/staff";
import { IncidentEditor } from "./incident-editor";

export const metadata: Metadata = { title: "Status notice" };

export default function StatusNoticePage() {
  return (
    <>
      <PageHeader
        eyebrow="Site"
        title="Status notice"
        description="A manual incident on the public status page, for outages the automatic checks can't see."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-80" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("ops.read");
  if (!allowed) return <Denied what="the status notice" />;
  return (
    <IncidentEditor
      value={await getIncident()}
      canWrite={
        can(staff.role, "catalog.write") && (!staff.cinemaId || staff.role === "super_admin")
      }
    />
  );
}
