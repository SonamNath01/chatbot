import { asc, eq, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { db, schema } from "@/db";
import { CinemaForm } from "@/components/admin/cinema-form";
import { CinemaScreens } from "@/components/admin/cinema-screens";
import { Denied, PageHeader, Panel, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Cinema" };

export default function CinemaPage(props: PageProps<"/admin/cinemas/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[720px]" />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({ params }: { params: PageProps<"/admin/cinemas/[id]">["params"] }) {
  const { id } = await params;
  const { staff, allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return <Denied what="cinemas" />;
  if (!z.uuid().safeParse(id).success) notFound();
  const cinema = await db.query.cinemas.findFirst({ where: eq(schema.cinemas.id, id) });
  if (!cinema) notFound();
  const [cities, screens] = await Promise.all([
    db.select().from(schema.cities).orderBy(asc(schema.cities.sort)),
    db
      .select({
        s: schema.screens,
        upcoming: sql<number>`(select count(*)::int from shows sh where sh.screen_id = screens.id and sh.starts_at > now() and sh.status = 'scheduled')`,
      })
      .from(schema.screens)
      .where(eq(schema.screens.cinemaId, id))
      .orderBy(asc(schema.screens.number)),
  ]);
  const canWrite =
    can(staff.role, "catalog.write") &&
    (staff.role === "super_admin" || !staff.cinemaId || staff.cinemaId === id);
  return (
    <>
      <PageHeader
        eyebrow={`Cinemas · ${cinema.shortCode}`}
        title={cinema.name}
        description={
          canWrite ? cinema.address : "Read only. This cinema belongs to another manager."
        }
        actions={
          <a
            href={`/en/cinemas/${cinema.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="micro text-ink-2 decoration-rule-strong hover:text-ink underline underline-offset-4"
          >
            View on site ↗
          </a>
        }
      />
      <div className="mt-8 flex flex-col gap-10">
        <section aria-labelledby="screens-title">
          <div className="border-ink mb-4 flex items-baseline justify-between border-b pb-2">
            <h2 id="screens-title" className="font-display text-[28px] leading-none">
              Screens
            </h2>
            <span className="micro text-ink-3">
              {screens.reduce((n, x) => n + (x.s.active ? x.s.capacity : 0), 0)} seats in service
            </span>
          </div>
          <CinemaScreens
            cinemaId={id}
            canWrite={canWrite}
            screens={screens.map(({ s, upcoming }) => ({ ...s, upcoming }))}
          />
        </section>
        <Panel title="Cinema details" meta={cinema.active ? "Open" : "Closed"}>
          <CinemaForm
            id={id}
            canWrite={canWrite}
            cities={cities.map((c) => ({ id: c.id, name: c.name.en }))}
            initial={{
              name: cinema.name,
              slug: cinema.slug,
              cityId: cinema.cityId,
              shortCode: cinema.shortCode,
              address: cinema.address,
              lat: cinema.lat,
              lng: cinema.lng,
              phone: cinema.phone,
              openingHours: cinema.openingHours,
              amenities: cinema.amenities,
              accessibility: cinema.accessibility,
              parking: cinema.parking,
              fnbNote: cinema.fnbNote,
              heroTone: cinema.heroTone,
              active: cinema.active,
            }}
          />
        </Panel>
      </div>
    </>
  );
}
