import { and, eq, gt, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { db, schema } from "@/db";
import { LayoutEditor } from "@/components/admin/layout-editor";
import { BtnLink, Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Seat layout" };

export default function ScreenLayoutPage(
  props: PageProps<"/admin/cinemas/[id]/screens/[screenId]">,
) {
  return (
    <Suspense fallback={<Skeleton className="h-[720px]" />}>
      <Content params={props.params} />
    </Suspense>
  );
}

async function Content({
  params,
}: {
  params: PageProps<"/admin/cinemas/[id]/screens/[screenId]">["params"];
}) {
  const { id, screenId } = await params;
  const { staff, allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return <Denied what="seat layouts" />;
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(screenId).success) notFound();
  const [screen, cinema] = await Promise.all([
    db.query.screens.findFirst({ where: eq(schema.screens.id, screenId) }),
    db.query.cinemas.findFirst({ where: eq(schema.cinemas.id, id) }),
  ]);
  if (!screen || !cinema || screen.cinemaId !== cinema.id) notFound();
  const booked = await db
    .selectDistinct({ label: schema.seats.label })
    .from(schema.bookingSeats)
    .innerJoin(schema.seats, eq(schema.seats.id, schema.bookingSeats.seatId))
    .innerJoin(schema.shows, eq(schema.shows.id, schema.bookingSeats.showId))
    .where(
      and(
        eq(schema.seats.screenId, screenId),
        isNull(schema.bookingSeats.releasedAt),
        gt(schema.shows.startsAt, new Date()),
      ),
    );
  const canWrite =
    can(staff.role, "catalog.write") &&
    (staff.role === "super_admin" || !staff.cinemaId || staff.cinemaId === cinema.id);
  return (
    <>
      <PageHeader
        eyebrow={`${cinema.shortCode} · Screen ${String(screen.number).padStart(2, "0")} · Seat layout`}
        title={screen.name}
        description={`${cinema.name}. The plan the site, the chat seat map and WhatsApp all sell from.`}
        actions={<BtnLink href={`/admin/cinemas/${cinema.id}`}>Back to {cinema.shortCode}</BtnLink>}
      />
      <LayoutEditor
        screenId={screen.id}
        layout={screen.layout}
        version={screen.layoutVersion}
        booked={booked.map((b) => b.label)}
        canWrite={canWrite}
      />
    </>
  );
}
