import { asc, count, desc } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { OfferManager } from "@/components/admin/offer-manager";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { sortOffers } from "@/lib/settings";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Offers & coupons" };

export default function OffersPage() {
  return (
    <>
      <PageHeader
        eyebrow="Commerce"
        title="Offers & coupons"
        description="Codes guests type at checkout, and the ones that apply themselves. Every rule here is checked again at payment."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[520px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="offers" />;
  const [offers, redemptions, fnb, cinemas] = await Promise.all([
    db.select().from(schema.offers).orderBy(desc(schema.offers.active), asc(schema.offers.code)),
    db
      .select({ offerId: schema.offerRedemptions.offerId, n: count() })
      .from(schema.offerRedemptions)
      .groupBy(schema.offerRedemptions.offerId),
    db
      .select({
        slug: schema.fnbItems.slug,
        name: schema.fnbItems.name,
        pricePaise: schema.fnbItems.pricePaise,
      })
      .from(schema.fnbItems)
      .orderBy(asc(schema.fnbItems.sort)),
    db.query.cinemas.findMany({
      columns: { id: true, name: true, shortCode: true },
      orderBy: (c, { asc }) => asc(c.name),
    }),
  ]);
  const used = new Map(redemptions.map((r) => [r.offerId, r.n]));
  const ordered = await sortOffers(offers);
  return (
    <OfferManager
      offers={ordered.map((o) => ({ ...o, redemptions: used.get(o.id) ?? 0 }))}
      fnb={fnb.map((f) => ({ slug: f.slug, name: f.name.en, pricePaise: f.pricePaise }))}
      cinemas={cinemas}
      canWrite={can(staff.role, "offers.write")}
      scopeCinemaId={staff.role === "super_admin" ? null : staff.cinemaId}
      now={new Date().toISOString()}
    />
  );
}
