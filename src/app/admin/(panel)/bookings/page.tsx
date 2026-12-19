import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/db";
import {
  BOOKING_LABEL,
  BOOKING_TONE,
  Badge,
  BtnLink,
  Denied,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Table,
  btnClass,
  cx,
} from "@/components/admin/ui";
import { rupees, whenShort } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { listBookings, PAGE_SIZE, parseBookingFilter, type BookingFilter } from "./query";

export const metadata: Metadata = { title: "Bookings" };

const CHANNEL: Record<string, string> = {
  web: "Site",
  whatsapp: "WhatsApp",
  box_office: "Counter",
  admin: "Admin",
};

export default function BookingsPage(props: PageProps<"/admin/bookings">) {
  return (
    <>
      <PageHeader
        eyebrow="Box office"
        title="Bookings"
        description="Find any ticket by code, phone, email, name or stub serial. Open one to resend, cancel or refund it."
      />
      <Suspense fallback={<ListSkeleton />}>
        <BookingList searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function BookingList({
  searchParams,
}: {
  searchParams: PageProps<"/admin/bookings">["searchParams"];
}) {
  const { staff, allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return <Denied what="bookings" />;
  const f = parseBookingFilter(await searchParams);
  const allCinemas = staff.role === "super_admin" || staff.role === "analyst";
  const [{ rows, total }, cinemas] = await Promise.all([
    listBookings(f, staff),
    allCinemas
      ? db.query.cinemas.findMany({
          columns: { id: true, name: true },
          orderBy: (c, { asc }) => asc(c.name),
        })
      : Promise.resolve([]),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (patch: Partial<Record<keyof BookingFilter, string | number | undefined>>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, ...patch }))
      if (v != null && v !== "" && !(k === "page" && v === 1)) p.set(k, String(v));
    return p.toString();
  };
  const filtered = !!(f.q || f.status || f.cinema || f.from || f.to);

  return (
    <div className="mt-8 flex flex-col gap-6">
      <Form
        action="/admin/bookings"
        className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto] lg:items-end"
        role="search"
      >
        <label className="col-span-2 flex flex-col gap-1.5 md:col-span-4 lg:col-span-1">
          <span className="micro text-ink-2">Search</span>
          <Input
            name="q"
            defaultValue={f.q}
            placeholder="IV7K3QPA, 98250 12345, name@…"
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Status</span>
          <Select name="status" defaultValue={f.status ?? ""}>
            <option value="">Any status</option>
            {Object.entries(BOOKING_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </label>
        {allCinemas ? (
          <label className="flex flex-col gap-1.5">
            <span className="micro text-ink-2">Cinema</span>
            <Select name="cinema" defaultValue={f.cinema ?? ""}>
              <option value="">All cinemas</option>
              {cinemas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </label>
        ) : (
          <span className="hidden lg:block" />
        )}
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Shows from</span>
          <Input type="date" name="from" defaultValue={f.from} className="font-mono" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Shows to</span>
          <Input type="date" name="to" defaultValue={f.to} className="font-mono" />
        </label>
        <div className="col-span-2 flex gap-2 md:col-span-4 lg:col-span-1">
          <button type="submit" className={cx(btnClass("primary"), "flex-1 lg:flex-none")}>
            Search
          </button>
          {filtered && (
            <Link href="/admin/bookings" className={btnClass("ghost")}>
              Clear
            </Link>
          )}
        </div>
      </Form>

      <section className="border-rule border" aria-labelledby="bookings-results">
        <div className="border-rule flex min-h-12 flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5">
          <h2 id="bookings-results" className="flex items-baseline gap-3 text-[15px] font-semibold">
            Results
            <span className="micro text-ink-3 font-normal tabular-nums">
              {total.toLocaleString("en-IN")} {total === 1 ? "booking" : "bookings"}
            </span>
          </h2>
          <span className="flex gap-2">
            <a
              href={`/api/admin/bookings/export?${qs({ page: undefined })}&format=xlsx`}
              className={btnClass("outline", "sm")}
              download
            >
              Excel
            </a>
            <a
              href={`/api/admin/bookings/export?${qs({ page: undefined })}`}
              className={btnClass("ghost", "sm")}
              download
            >
              CSV
            </a>
          </span>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            art="stub"
            title={filtered ? "No stub matches that." : "No bookings yet."}
            body={
              filtered
                ? "Check the code for look-alike letters, or widen the dates."
                : "Bookings from the site, chat and WhatsApp land here the moment they're paid."
            }
          />
        ) : (
          <>
            <ul className="divide-rule divide-y md:hidden">
              {rows.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/admin/bookings/${r.id}`}
                    className="hover:bg-paper-2 active:bg-paper-3 flex flex-col gap-1.5 px-4 py-3.5 transition-colors"
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="font-mono text-[15px] font-medium tracking-[0.06em]">
                        {r.code}
                      </span>
                      <Badge tone={BOOKING_TONE[r.status] ?? "neutral"}>
                        {BOOKING_LABEL[r.status] ?? r.status}
                      </Badge>
                    </span>
                    <span className="truncate text-[15px]">{r.film}</span>
                    <span className="text-ink-3 flex items-baseline justify-between gap-3 font-mono text-[12px] tabular-nums">
                      <span className="truncate">
                        {whenShort(r.startsAt)} · {r.cinema} · {r.seats || "—"}
                      </span>
                      <span className="text-ink">{rupees(r.totalPaise)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden px-4 md:block">
              <Table>
                <thead>
                  <tr>
                    <th>Booking</th>
                    <th>Film</th>
                    <th>Show</th>
                    <th>Seats</th>
                    <th className="text-right!">Total</th>
                    <th>Status</th>
                    <th>Via</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="group relative">
                      <td>
                        <Link
                          href={`/admin/bookings/${r.id}`}
                          className="focus-visible:after:outline-ink font-mono text-[14px] font-medium tracking-[0.06em] group-hover:underline after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2"
                        >
                          {r.code}
                        </Link>
                        <p className="text-ink-3 mt-0.5 max-w-[16ch] truncate text-[12px]">
                          {r.contactName ?? r.contactEmail ?? "Guest"}
                        </p>
                      </td>
                      <td className="max-w-[22ch] truncate">{r.film}</td>
                      <td className="font-mono text-[13px] whitespace-nowrap tabular-nums">
                        {whenShort(r.startsAt)}
                        <p className="text-ink-3 mt-0.5 font-sans text-[12px]">
                          {r.cinema} · {r.screen}
                        </p>
                      </td>
                      <td className="max-w-[14ch] truncate font-mono text-[13px]">
                        {r.seats || "—"}
                      </td>
                      <td className="text-right font-mono text-[13px] tabular-nums">
                        {rupees(r.totalPaise)}
                      </td>
                      <td>
                        <Badge tone={BOOKING_TONE[r.status] ?? "neutral"}>
                          {BOOKING_LABEL[r.status] ?? r.status}
                        </Badge>
                      </td>
                      <td className="text-ink-2 text-[13px]">
                        {CHANNEL[r.channel] ?? r.channel}
                        {r.conversationId ? " chat" : ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          </>
        )}
        {pages > 1 && (
          <nav
            aria-label="Pages"
            className="border-rule flex items-center justify-between gap-3 border-t px-4 py-3"
          >
            <span className="micro text-ink-3 tabular-nums">
              Page {f.page} of {pages}
            </span>
            <div className="flex gap-2">
              {f.page > 1 ? (
                <BtnLink size="sm" href={`/admin/bookings?${qs({ page: f.page - 1 })}`}>
                  Newer
                </BtnLink>
              ) : (
                <span
                  aria-disabled
                  className={cx(btnClass("outline", "sm"), "pointer-events-none opacity-40")}
                >
                  Newer
                </span>
              )}
              {f.page < pages ? (
                <BtnLink size="sm" href={`/admin/bookings?${qs({ page: f.page + 1 })}`}>
                  Older
                </BtnLink>
              ) : (
                <span
                  aria-disabled
                  className={cx(btnClass("outline", "sm"), "pointer-events-none opacity-40")}
                >
                  Older
                </span>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="mt-8" aria-busy="true" aria-label="Loading bookings">
      <Skeleton className="h-16 w-full" />
      <div className="border-rule mt-6 border">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="border-rule flex gap-6 border-b px-4 py-4 last:border-0">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-28" />
            <Skeleton className="ml-auto h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}
