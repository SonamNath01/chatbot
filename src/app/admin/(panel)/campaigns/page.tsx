import type { Metadata } from "next";
import { and, desc, eq, sql } from "drizzle-orm";
import { consented } from "@/lib/account/profile";
import { Suspense } from "react";
import { CampaignComposer } from "@/components/account/campaign-composer";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { db, schema } from "@/db";
import { pageStaffWith } from "@/lib/admin/guard";

export const metadata: Metadata = { title: "Campaigns" };

export default function CampaignsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Commerce"
        title="Offer and release campaigns"
        description="WhatsApp, email and push to customers who opted in to offers on My Max. Each person gets a campaign once, in their own language."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("offers.write");
  if (!allowed || (staff.cinemaId && staff.role !== "super_admin"))
    return <Denied what="campaigns" />;
  const [[{ n }], sent] = await Promise.all([
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.customerProfiles)
      .where(consented("marketing")),
    db
      .select({
        id: schema.auditLog.entityId,
        after: schema.auditLog.after,
        at: schema.auditLog.createdAt,
      })
      .from(schema.auditLog)
      .where(
        and(eq(schema.auditLog.action, "campaign.send"), eq(schema.auditLog.entity, "campaign")),
      )
      .orderBy(desc(schema.auditLog.createdAt))
      .limit(10),
  ]);
  return (
    <CampaignComposer
      audience={n}
      history={sent.map((s) => {
        const a = s.after as { title: { en: string }; audience: number; url: string };
        return {
          id: s.id ?? "",
          title: a.title.en,
          audience: a.audience,
          url: a.url,
          at: s.at.toISOString(),
        };
      })}
    />
  );
}
