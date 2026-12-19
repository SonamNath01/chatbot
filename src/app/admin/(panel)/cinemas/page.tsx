import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { LayoutThumb } from "@/components/admin/cinema-layout-thumb";
import { Badge, BtnLink, Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { num } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";

export const metadata: Metadata = { title: "Cinemas & screens" };

export default function CinemasPage() {
  return (
    <>
      <Suspense fallback={<Head admin={false} />}>
        <HeadFor />
      </Suspense>
      <Suspense fallback={<Skeleton className="mt-8 h-[640px]" />}>
        <List />
      </Suspense>
    </>
  );
}

function Head({ admin }: { admin: boolean }) {
  return (
    <PageHeader
      eyebrow="Programme"
      title="Cinemas & screens"
      description="Four houses, every hall in them, and the seat plan the site and the assistant sell from."
      actions={
        admin ? (
          <BtnLink href="/admin/cinemas/new" variant="primary">
            Open a cinema
          </BtnLink>
        ) : null
      }
    />
  );
}

async function HeadFor() {
  const { staff } = await pageStaffWith("bookings.read");
  return <Head admin={staff.role === "super_admin"} />;
}

async function List() {
  const { staff, allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return <Denied what="cinemas" />;
  const [cinemas, cities, screens] = await Promise.all([
    db.select().from(schema.cinemas).orderBy(asc(schema.cinemas.createdAt)),
    db.select().from(schema.cities),
    db.select().from(schema.screens).orderBy(asc(schema.screens.number)),
  ]);
  const mine = (id: string) =>
    !staff.cinemaId ||
    staff.role === "super_admin" ||
    staff.role === "analyst" ||
    staff.cinemaId === id;
  const sorted = [...cinemas].sort((a, b) => Number(mine(b.id)) - Number(mine(a.id)));
  return (
    <div className="mt-8 flex flex-col gap-14">
      {sorted.map((c) => {
        const hall = screens.filter((s) => s.cinemaId === c.id);
        const seats = hall.filter((s) => s.active).reduce((n, s) => n + s.capacity, 0);
        return (
          <section
            key={c.id}
            aria-labelledby={`cin-${c.id}`}
            className={mine(c.id) ? "" : "opacity-70"}
          >
            <div className="border-ink flex flex-col gap-3 border-b pb-3 md:flex-row md:items-end md:justify-between">
              <div className="min-w-0">
                <p className="micro text-ink-3">
                  {c.shortCode} · {cities.find((x) => x.id === c.cityId)?.name.en} ·{" "}
                  {c.openingHours.open}–{c.openingHours.close}
                </p>
                <h2
                  id={`cin-${c.id}`}
                  className="font-display mt-1 text-[36px] leading-none md:text-[44px]"
                >
                  <Link
                    href={`/admin/cinemas/${c.id}`}
                    className="decoration-exit decoration-2 underline-offset-[6px] hover:underline"
                  >
                    {c.name}
                  </Link>
                </h2>
                <p className="text-ink-2 mt-2 text-[14px]">{c.address}</p>
              </div>
              <div className="flex items-center gap-6">
                {!c.active && <Badge tone="exit">Closed</Badge>}
                <div className="text-right">
                  <p className="font-mono text-[28px] leading-none tabular-nums">{num(seats)}</p>
                  <p className="micro text-ink-3 mt-1">
                    Seats · {hall.length} {hall.length === 1 ? "screen" : "screens"}
                  </p>
                </div>
              </div>
            </div>
            <ul className="border-house-3 bg-house mt-4 grid grid-cols-2 border-t border-l sm:grid-cols-3 xl:grid-cols-6">
              {hall.map((s) => (
                <li key={s.id} className="border-house-3 border-r border-b">
                  <Link
                    href={`/admin/cinemas/${c.id}/screens/${s.id}`}
                    className="group bg-house text-house-ink hover:bg-house-2 focus-visible:bg-house-2 focus-visible:outline-house-ink flex h-full flex-col gap-3 p-4 transition-colors"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-house-ink-3 font-mono text-[11px] tabular-nums">
                        SCR {String(s.number).padStart(2, "0")}
                      </span>
                      {s.isPremium && <span className="micro text-seat-prime">Premium</span>}
                    </div>
                    <LayoutThumb
                      layout={s.layout}
                      className="h-20 w-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                    />
                    <div className="mt-auto">
                      <p className="font-display text-[22px] leading-tight">{s.name}</p>
                      <p className="micro text-house-ink-3 mt-1">
                        {s.capacity} seats · {s.formats.join(" ")}
                        {!s.active && " · off"}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
