import { and, asc, eq, gte, inArray, lt, ne, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { ShowScheduler } from "@/components/admin/show-scheduler";
import { Badge, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith, scopeCinema } from "@/lib/admin/guard";
import { can } from "@/lib/staff";
import { addDaysKey, fromIST, istDateKey } from "@/lib/time";

export const metadata: Metadata = { title: "Shows" };

export default function ShowsPage(props: PageProps<"/admin/shows">) {
  return (
    <>
      <PageHeader
        eyebrow="Programme"
        title="Shows"
        description="The schedule for every screen, a day at a time. Click an empty stretch of a screen to add a show; clashes, cleaning time included, are flagged in red."
      />
      <Suspense fallback={<Skeleton className="mt-6 h-[28rem] w-full" />}>
        <Schedule searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Schedule({
  searchParams,
}: {
  searchParams: PageProps<"/admin/shows">["searchParams"];
}) {
  const { staff, allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return null;
  const sp = await searchParams;
  const today = istDateKey();
  const date = typeof sp.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const cinemas = await db
    .select({ id: schema.cinemas.id, name: schema.cinemas.name })
    .from(schema.cinemas)
    .where(eq(schema.cinemas.active, true))
    .orderBy(asc(schema.cinemas.name));
  const requested = typeof sp.cinema === "string" ? sp.cinema : null;
  const cinemaId =
    scopeCinema(staff, requested && cinemas.some((c) => c.id === requested) ? requested : null) ??
    cinemas[0]?.id;
  if (!cinemaId) return <p className="text-ink-3 mt-8">No cinemas yet.</p>;

  const from = fromIST(date, "06:00");
  const to = fromIST(addDaysKey(date, 1), "06:00");
  const stripFrom = addDaysKey(date < today ? date : today, 0);
  const [screens, films, showRows, counts] = await Promise.all([
    db
      .select()
      .from(schema.screens)
      .where(and(eq(schema.screens.cinemaId, cinemaId), eq(schema.screens.active, true)))
      .orderBy(asc(schema.screens.number)),
    db
      .select({
        id: schema.films.id,
        title: schema.films.title,
        runtimeMin: schema.films.runtimeMin,
        status: schema.films.status,
        palette: schema.films.palette,
        languages: sql<
          string[]
        >`coalesce((select json_agg(fl.language order by fl.dubbed, fl.language) from film_languages fl where fl.film_id = ${schema.films.id}), '[]')`,
        formats: sql<
          string[]
        >`coalesce((select json_agg(ff.format) from film_formats ff where ff.film_id = ${schema.films.id}), '[]')`,
      })
      .from(schema.films)
      .where(ne(schema.films.status, "archived"))
      .orderBy(asc(schema.films.title)),
    db
      .select({
        show: schema.shows,
        sold: sql<number>`(select count(*)::int from booking_seats bs where bs.show_id = ${schema.shows.id} and bs.released_at is null)`,
        bookings: sql<number>`(select count(*)::int from bookings b where b.show_id = ${schema.shows.id} and b.status in ('paid','checked_in'))`,
      })
      .from(schema.shows)
      .where(
        and(
          eq(schema.shows.cinemaId, cinemaId),
          gte(schema.shows.startsAt, from),
          lt(schema.shows.startsAt, to),
        ),
      )
      .orderBy(asc(schema.shows.startsAt)),
    db.execute(sql`
      select to_char((s.starts_at at time zone 'Asia/Kolkata') - interval '6 hours', 'YYYY-MM-DD') as day, count(*)::int as n
      from shows s where s.cinema_id = ${cinemaId} and s.status = 'scheduled'
        and s.starts_at >= ${fromIST(stripFrom, "06:00").toISOString()}::timestamptz and s.starts_at < ${fromIST(addDaysKey(stripFrom, 14), "06:00").toISOString()}::timestamptz
      group by 1`) as unknown as Promise<{ day: string; n: number }[]>,
  ]);
  const byDay = new Map(counts.map((c) => [c.day, c.n]));
  const filmIds = new Set(showRows.map((r) => r.show.filmId));
  const extra = filmIds.size
    ? await db
        .select({
          id: schema.films.id,
          title: schema.films.title,
          runtimeMin: schema.films.runtimeMin,
          status: schema.films.status,
          palette: schema.films.palette,
        })
        .from(schema.films)
        .where(inArray(schema.films.id, [...filmIds]))
    : [];
  const allFilms = [
    ...films,
    ...extra
      .filter((e) => !films.some((f) => f.id === e.id))
      .map((e) => ({ ...e, languages: [] as string[], formats: [] as string[] })),
  ];
  const canWrite = can(staff.role, "shows.write");

  return (
    <>
      {!canWrite && <Badge className="mt-6">Read only</Badge>}
      <ShowScheduler
        date={date}
        today={today}
        days={Array.from({ length: 14 }, (_, i) => addDaysKey(stripFrom, i)).map((key) => ({
          key,
          count: byDay.get(key) ?? 0,
        }))}
        cinemas={cinemas}
        cinemaId={cinemaId}
        pinned={staff.role !== "super_admin" && staff.role !== "analyst"}
        screens={screens.map((s) => ({
          id: s.id,
          name: s.name,
          number: s.number,
          formats: s.formats,
          capacity: s.capacity,
          isPremium: s.isPremium,
        }))}
        films={allFilms.map((f) => ({
          id: f.id,
          title: f.title,
          runtimeMin: f.runtimeMin,
          status: f.status,
          ground: f.palette.ground,
          languages: f.languages,
          formats: f.formats as never,
        }))}
        shows={showRows.map((r) => ({
          id: r.show.id,
          filmId: r.show.filmId,
          screenId: r.show.screenId,
          startsAt: r.show.startsAt.toISOString(),
          endsAt: r.show.endsAt.toISOString(),
          language: r.show.language,
          format: r.show.format,
          status: r.show.status,
          sold: r.sold,
          bookings: r.bookings,
        }))}
        canWrite={canWrite}
      />
    </>
  );
}
