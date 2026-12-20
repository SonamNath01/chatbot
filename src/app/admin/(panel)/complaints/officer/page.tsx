import type { Metadata } from "next";
import { Suspense } from "react";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { OfficerEditor } from "@/components/care/admin-officer";
import { pageStaffWith } from "@/lib/admin/guard";
import { getCareContacts, getGrievanceOfficer } from "@/lib/care/settings";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Grievance officer" };

export default function OfficerPage() {
  return (
    <>
      <PageHeader
        eyebrow="Care"
        title="Grievance officer"
        description="The law asks us to name a grievance officer with working contact details. These show on the complaints and privacy pages, in chat and in every complaint reply. The contacts below receive routed complaints."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[560px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("inbox");
  if (!allowed) return <Denied what="the grievance officer settings" />;
  const [officer, contacts] = await Promise.all([getGrievanceOfficer(), getCareContacts()]);
  return (
    <OfficerEditor
      officer={officer}
      contacts={contacts}
      canWrite={can(staff.role, "policy.write")}
    />
  );
}
