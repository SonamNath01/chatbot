import type { Metadata } from "next";
import { Suspense } from "react";
import { desc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { PolicyEditor, PolicyVersions } from "@/components/admin/policy-editor";
import { when } from "@/lib/admin/format";
import { describePolicy } from "@/lib/booking/cancellation";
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
  const [policy, versions] = await Promise.all([
    getCancellationPolicy(),
    db
      .select({ v: schema.policyVersions, by: schema.staff.displayName })
      .from(schema.policyVersions)
      .leftJoin(schema.staff, eq(schema.staff.userId, schema.policyVersions.createdBy))
      .orderBy(desc(schema.policyVersions.version))
      .limit(20),
  ]);
  const canWrite = can(staff.role, "policy.write");
  return (
    <>
      <PolicyEditor policy={policy} canWrite={canWrite} />
      <div className="mt-8 max-w-3xl">
        <PolicyVersions
          canWrite={canWrite}
          active={(policy as { version?: number }).version ?? null}
          versions={versions.map(({ v, by }) => ({
            version: v.version,
            note: v.note,
            by,
            at: when(v.createdAt),
            summary: describePolicy(v.policy),
          }))}
        />
      </div>
    </>
  );
}
