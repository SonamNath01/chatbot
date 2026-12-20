import type { Metadata } from "next";
import { Suspense } from "react";
import { CannedEditor } from "@/components/admin/canned-editor";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { DEFAULT_CANNED } from "@/lib/admin/canned";
import { pageStaffWith } from "@/lib/admin/guard";
import { getSetting } from "@/lib/settings";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Canned replies" };

export default function CannedPage() {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title="Canned replies"
        description="Saved answers agents drop into a chat with one tap. The inbox shows the set in the customer's language; {name} becomes the agent's name."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[520px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("inbox");
  if (!allowed) return <Denied what="canned replies" />;
  return (
    <CannedEditor
      value={await getSetting("canned_replies", DEFAULT_CANNED)}
      canWrite={
        can(staff.role, "catalog.write") && (!staff.cinemaId || staff.role === "super_admin")
      }
      agent={staff.name}
    />
  );
}
