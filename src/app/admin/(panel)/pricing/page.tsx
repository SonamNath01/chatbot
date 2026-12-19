import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { PricingManager } from "@/components/admin/pricing-manager";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Pricing" };

export default function PricingPage() {
  return (
    <>
      <PageHeader
        eyebrow="Commerce"
        title="Pricing"
        description="Base prices per seat category, then surcharges and time-of-week adjustments stacked on top. The most specific base wins."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[520px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="pricing" />;
  const [rules, cinemas] = await Promise.all([
    db
      .select()
      .from(schema.priceRules)
      .orderBy(asc(schema.priceRules.priority), asc(schema.priceRules.name)),
    db.query.cinemas.findMany({
      columns: { id: true, name: true, shortCode: true },
      orderBy: (c, { asc }) => asc(c.name),
    }),
  ]);
  return (
    <PricingManager
      rules={rules}
      cinemas={cinemas}
      canWrite={can(staff.role, "pricing.write")}
      defaultCinemaId={staff.cinemaId ?? cinemas[0]?.id ?? ""}
    />
  );
}
