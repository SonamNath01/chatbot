import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/admin/auto-refresh";
import { Denied, EmptyState, PageHeader, Skeleton, cx } from "@/components/admin/ui";
import { pageStaffWith, scopeCinema } from "@/lib/admin/guard";
import { fillBand, getLiveShows, type LiveShow } from "@/lib/admin/live";
import { addDaysKey, fmtIST, istDateKey } from "@/lib/time";

export const metadata: Metadata = { title: "Seat heatmap" };

const BAND = [
  { cls: "bg-bg-2 text-ink-2", label: "Under 15%" },
  { cls: "bg-[#3a3324] text-ink", label: "15–40%" },
  { cls: "bg-[#6b5326] text-ink", label: "40–70%" },
  { cls: "bg-[#b8873f] text-amber-ink", label: "70–90%" },
  { cls: "bg-amber text-amber-ink", label: "90%+" },
];

export default function HeatmapPage(props: PageProps<"/admin/heatmap">) {
  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title="Seat heatmap"
        description="Every show today, coloured by how full it is. Held seats count, so you see a rush as it happens."
        actions={<AutoRefresh seconds={30} />}
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[520px]" />}>
        <Content searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Content({
  searchParams,
}: {
  searchParams: PageProps<"/admin/heatmap">["searchParams"];
}) {
  const { staff, allowed } = await pageStaffWith("bookings.read");
  if (!allowed) return <Denied what="the seat heatmap" />;
  const today = istDateKey();
  const raw = (await searchParams).day;
  const day = raw === "tomorrow" ? addDaysKey(today, 1) : today;
  const shows = await getLiveShows(day, scopeCinema(staff));
  const byScreen = new Map<string, LiveShow[]>();
  for (const s of shows) {
    const k = `${s.cinema.replace(/^Max Cinema /, "")} · ${s.screen}`;
    byScreen.set(k, [...(byScreen.get(k) ?? []), s]);
  }
  const sold = shows.reduce((a, s) => a + s.sold, 0);
  const cap = shows.reduce((a, s) => a + s.capacity, 0);

  return (
    <div className="mt-8 flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <nav aria-label="Day" className="flex gap-1">
          {[
            ["today", "Today"],
            ["tomorrow", "Tomorrow"],
          ].map(([k, l]) => {
            const on = (raw === "tomorrow") === (k === "tomorrow");
            return (
              <Link
                key={k}
                href={k === "today" ? "/admin/heatmap" : "/admin/heatmap?day=tomorrow"}
                aria-current={on ? "page" : undefined}
                className={cx(
                  "rounded-full px-4 py-2 text-[14px] transition-colors",
                  on ? "bg-ink text-paper" : "text-ink-2 hover:bg-paper-2",
                )}
              >
                {l}
              </Link>
            );
          })}
        </nav>
        <p className="text-ink-2 text-[14px]">
          <span className="text-ink font-mono tabular-nums">{shows.length}</span> shows ·{" "}
          <span className="text-ink font-mono tabular-nums">
            {cap ? Math.round((sold / cap) * 100) : 0}%
          </span>{" "}
          sold
        </p>
        <ul className="flex flex-wrap gap-3 text-[12.5px]" aria-label="Legend">
          {BAND.map((b) => (
            <li key={b.label} className="text-ink-2 flex items-center gap-1.5">
              <span aria-hidden className={cx("size-3 rounded-[4px]", b.cls)} />
              {b.label}
            </li>
          ))}
        </ul>
      </div>
      {shows.length === 0 ? (
        <EmptyState
          art="screen"
          title="No shows scheduled."
          body="Add shows in the scheduler and they light up here."
        />
      ) : (
        <div className="flex flex-col gap-2">
          {[...byScreen].map(([screen, list]) => (
            <section
              key={screen}
              className="grid gap-2 md:grid-cols-[200px_minmax(0,1fr)] md:items-start"
            >
              <h2 className="text-ink-2 truncate text-[13.5px] md:pt-3">{screen}</h2>
              <ul className="flex flex-wrap gap-2">
                {list.map((s) => {
                  const rate = s.capacity ? (s.sold + s.held) / s.capacity : 0;
                  return (
                    <li key={s.id}>
                      <Link
                        href={`/admin/shows?d=${day}&cinema=${s.cinemaId}`}
                        title={`${s.film}: ${s.sold} sold, ${s.held} held of ${s.capacity}`}
                        className={cx(
                          "flex min-w-[104px] flex-col rounded-xs px-3 py-2 transition-transform hover:-translate-y-0.5 active:scale-[0.98] motion-reduce:transition-none",
                          BAND[fillBand(rate)].cls,
                        )}
                      >
                        <span className="font-mono text-[14px] font-medium tabular-nums">
                          {fmtIST(s.startsAt, "HH:mm")}
                        </span>
                        <span className="max-w-[140px] truncate text-[12px] opacity-80">
                          {s.film}
                        </span>
                        <span className="font-mono text-[12px] tabular-nums">
                          {Math.round(rate * 100)}%{s.held ? ` · ${s.held} held` : ""}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
