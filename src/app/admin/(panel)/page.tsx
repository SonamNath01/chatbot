import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { db } from "@/db";
import {
  Funnel,
  Heatmap,
  RankList,
  SeatMeter,
  SplitBar,
  Sparkline,
  TakingsChart,
} from "@/components/admin/charts";
import { ExportMenu, LiveStamp, RangeFilters } from "@/components/admin/dashboard-controls";
import { Badge, Delta, PageHeader, Skeleton, cx } from "@/components/admin/ui";
import { getDashboard, getOccupancy } from "@/lib/admin/analytics";
import { parseRange, rangeQuery, type RangeFilter } from "@/lib/admin/filters";
import {
  DOW,
  LANG_LABEL,
  day,
  duration,
  num,
  numShort,
  pct,
  rupees,
  rupeesShort,
  whenShort,
} from "@/lib/admin/format";
import type { ScreenLayout } from "@/lib/types";
import { pageStaffWith } from "@/lib/admin/guard";
import { addDaysKey, fromIST, fmtIST, istDateKey } from "@/lib/time";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage(props: PageProps<"/admin">) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <Dashboard searchParams={props.searchParams} />
    </Suspense>
  );
}

/** Deltas only mean something when the previous window had real activity. */
const change = (cur: number, prev: number, prevBase: number, curBase: number) =>
  prev > 0 && prevBase >= curBase * 0.1 ? (cur - prev) / prev : null;

async function Dashboard({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) redirect(staff.role === "box_office" ? "/admin/inbox" : "/admin/bookings");
  const sp = await searchParams;
  const r = parseRange(sp, staff);
  const today = istDateKey();
  const nextKey = addDaysKey(today, 6);
  const next: RangeFilter = {
    ...r,
    fromKey: today,
    toKey: nextKey,
    from: new Date(),
    to: fromIST(addDaysKey(nextKey, 1)),
    days: 7,
  };
  const occWindow = sp.occ === "range" ? "range" : "next";
  const [d, ahead, cinemas, screens] = await Promise.all([
    getDashboard(r),
    occWindow === "next" ? getOccupancy(next) : null,
    db.query.cinemas.findMany({
      columns: { id: true, name: true, shortCode: true },
      orderBy: (c, { asc }) => asc(c.name),
    }),
    db.query.screens.findMany({ columns: { id: true, layout: true } }),
  ]);
  const occ = ahead ?? d.occupancy;
  const { current: cur, previous: prev } = d.sales;
  const dd = (c: number, p: number) => change(c, p, prev.orders, cur.orders);
  const pinned = staff.role !== "super_admin" && staff.role !== "analyst";
  const cinemaName = cinemas.find((c) => c.id === r.cinemaId)?.name ?? "All four cinemas";
  const names = new Map(cinemas.map((c) => [c.shortCode, c.name.replace(/^Max Cinema /, "")]));
  const q = rangeQuery(r);
  const occHref = (w: string) =>
    `/admin?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(q)), occ: w })}`;
  const bot = d.bot;
  const botOrders = bot.bookings.webChat.orders + bot.bookings.whatsapp.orders;

  return (
    <div className="flex flex-col gap-10">
      <PageHeader
        eyebrow={`${cinemaName} · ${fmtIST(r.from, "d MMM")} – ${fmtIST(fromIST(r.toKey), "d MMM yyyy")}`}
        title={<>The house report</>}
        description="Takings, seats, films and the assistant, in one place. Times are IST; money is net of refunds unless it says gross."
        actions={
          <>
            <LiveStamp generatedAt={d.generatedAt} />
            <ExportMenu query={q} />
          </>
        }
      />
      <div className="-mt-4 flex flex-wrap items-center justify-between gap-3">
        <RangeFilters
          from={r.fromKey}
          to={r.toKey}
          today={today}
          cinemaId={r.cinemaId}
          cinemas={cinemas}
          pinned={pinned}
        />
        {pinned && <Badge>Scoped to {cinemaName}</Badge>}
      </div>

      <section
        aria-label="Key figures"
        className="bg-rule grid grid-cols-2 gap-px overflow-hidden rounded-[18px] md:grid-cols-3 xl:grid-cols-5"
      >
        <Kpi
          className="col-span-2 md:col-span-1"
          label="Net takings"
          value={rupees(cur.netPaise)}
          delta={dd(cur.netPaise, prev.netPaise)}
          foot={`${rupeesShort(cur.grossPaise)} gross · ${rupeesShort(cur.refundsPaise)} refunded`}
          spark={d.sales.series.map((s) => s.grossPaise)}
        />
        <Kpi
          label="Tickets sold"
          value={num(cur.tickets)}
          delta={dd(cur.tickets, prev.tickets)}
          foot={`${num(cur.orders)} orders`}
        />
        <Kpi
          label="Average order"
          value={rupees(cur.aovPaise)}
          delta={dd(cur.aovPaise, prev.aovPaise)}
          foot="Per paid booking"
        />
        <Kpi
          label="F&B attach"
          value={pct(cur.fnbAttach, 0)}
          delta={dd(cur.fnbAttach, prev.fnbAttach)}
          foot={`${rupeesShort(cur.fnbPaise)} at the counter`}
        />
        <Kpi
          label={occWindow === "next" ? "Sold, next 7 days" : "Occupancy"}
          value={pct(occ.overall.rate)}
          foot={`${num(occ.overall.sold)} of ${num(occ.overall.capacity)} seats`}
        />
      </section>

      <Reel
        n="00"
        title="Every hall"
        meta={occWindow === "next" ? "Seats sold for the next 7 days" : "Seats sold in the range"}
      >
        <Building rows={occ.byScreen} screens={screens} names={names} />
      </Reel>

      <Reel
        n="01"
        title="Takings"
        meta={`${rupees(cur.grossPaise)} gross over ${r.days} ${r.days === 1 ? "day" : "days"}`}
      >
        <TakingsChart
          caption="Gross takings per day"
          points={d.sales.series.map((s, i) => ({
            day: s.day,
            label: day(fromIST(s.day, "12:00")),
            short: fmtIST(fromIST(s.day, "12:00"), r.days > 14 ? "d MMM" : "EEE d"),
            value: s.grossPaise,
            prev: null,
            lines: [
              `${num(s.tickets)} tickets · ${num(s.orders)} orders`,
              i === d.sales.series.length - 1 && s.day === today ? "Today, still counting" : "",
            ].filter(Boolean),
          }))}
        />
        <p className="text-ink-3 mt-3 flex items-center gap-2 text-[12px]">
          <span className="bg-exit inline-block size-2.5" aria-hidden /> Best day in the range.
          Hover a bar for tickets and orders.
        </p>
      </Reel>

      <div className="grid gap-10 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Reel
          n="02"
          title="Seats sold"
          meta={occWindow === "next" ? "Shows in the next 7 days" : "Shows in the range"}
          actions={
            <nav
              aria-label="Occupancy window"
              className="bg-fg/8 flex rounded-full p-1 text-[13px] font-[600]"
            >
              {[
                ["next", "Next 7D"],
                ["range", "In range"],
              ].map(([w, l]) => (
                <a
                  key={w}
                  href={occHref(w)}
                  aria-current={occWindow === w ? "true" : undefined}
                  className={cx(
                    "flex h-8 items-center rounded-full px-3.5",
                    occWindow === w ? "bg-ink text-paper" : "text-ink-2 hover:text-ink",
                  )}
                >
                  {l}
                </a>
              ))}
            </nav>
          }
        >
          <ul className="flex flex-col">
            {occ.byCinema.map((c) => (
              <li
                key={c.id}
                className="border-rule grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-t py-3 first:border-t-0 first:pt-0"
              >
                <span className="truncate text-[14px] font-medium">
                  {c.name.replace(/^Max Cinema /, "")}
                </span>
                <span className="font-mono text-[13px] tabular-nums">{pct(c.rate)}</span>
                <SeatMeter rate={c.rate} label={`${c.name}: ${pct(c.rate)} sold`} />
                <span className="text-ink-3 font-mono text-[11px] tabular-nums">
                  {num(c.sold)}/{num(c.capacity)} · {c.shows} shows
                </span>
              </li>
            ))}
          </ul>
          <h3 className="micro border-rule text-ink-3 mt-8 border-b pb-2">Fullest shows</h3>
          <ul>
            {occ.topShows.slice(0, 6).map((s) => (
              <li
                key={s.id}
                className="border-rule grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-b py-2 text-[13px] last:border-b-0"
              >
                <span className="truncate">
                  {s.film}{" "}
                  <span className="text-ink-3">
                    · {s.cinema} {s.screen}
                  </span>
                </span>
                <span className="font-mono text-[12px] tabular-nums">
                  <span className="text-ink-3">{whenShort(s.startsAt)}</span>{" "}
                  <span className={cx(s.rate >= 0.8 && "text-exit-ink")}>{pct(s.rate, 0)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Reel>
        <Reel n="03" title="When the house fills" meta="Occupancy by start time and weekday">
          <Heatmap cells={occ.heatmap} caption="Occupancy by weekday and show start hour" />
        </Reel>
      </div>

      <div className="grid gap-10 xl:grid-cols-2">
        <Reel n="04" title="Top films" meta="By gross takings">
          <RankList
            empty="No paid bookings in this range yet."
            items={d.films.slice(0, 8).map((f) => ({
              key: f.id,
              title: f.title,
              sub: `${num(f.tickets)} tickets · ${num(f.orders)} orders`,
              value: f.grossPaise,
              display: rupeesShort(f.grossPaise),
            }))}
          />
        </Reel>
        <Reel n="05" title="From visit to paid" meta="Web sessions that visited in the range">
          <Funnel caption="Booking funnel" steps={d.funnel} />
          <p className="text-ink-3 mt-4 text-[12px]">
            {d.funnel[0].count
              ? `${pct(d.funnel[d.funnel.length - 1].ofFirst)} of visitors paid.`
              : "No tracked visits in this range."}{" "}
            Each band is the share of sessions that reached the next step.
          </p>
        </Reel>
      </div>

      <Reel
        n="06"
        title="Cancellations & refunds"
        meta={`${pct(d.cancellations.cancelRate)} of bookings cancelled`}
      >
        <div className="grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 self-start">
            <Fig label="Cancelled" value={num(d.cancellations.cancelled)} />
            <Fig label="Refunds" value={num(d.cancellations.refunds)} />
            <Fig label="Refunded" value={rupees(d.cancellations.refundedPaise)} />
            <Fig label="Cancel rate" value={pct(d.cancellations.cancelRate)} />
            <div className="col-span-2 flex flex-wrap gap-2">
              {d.cancellations.byStatus.map((s) => (
                <Badge
                  key={s.status}
                  tone={
                    s.status === "processed" ? "go" : s.status === "failed" ? "exit" : "caution"
                  }
                >
                  {s.status} · {s.count}
                </Badge>
              ))}
            </div>
          </dl>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-[13px]">
              <thead>
                <tr className="micro text-ink-3 text-left">
                  <th className="pb-2 font-normal">Booking</th>
                  <th className="pb-2 font-normal">Reason</th>
                  <th className="pb-2 font-normal">When</th>
                  <th className="pb-2 text-right font-normal">Refund</th>
                </tr>
              </thead>
              <tbody>
                {d.cancellations.recent.map((x) => (
                  <tr key={x.id + x.createdAt} className="border-rule border-t">
                    <td className="py-2">
                      <a
                        href={`/admin/bookings/${x.id}`}
                        className="decoration-rule-strong hover:decoration-ink font-mono underline underline-offset-4"
                      >
                        {x.code}
                      </a>
                    </td>
                    <td className="text-ink-2 max-w-56 truncate py-2">{x.reason}</td>
                    <td className="text-ink-3 py-2 font-mono tabular-nums">
                      {whenShort(x.createdAt)}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {rupees(x.amountPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!d.cancellations.recent.length && (
              <p className="text-ink-3 py-6 text-center text-[13px]">No refunds in this range.</p>
            )}
          </div>
        </div>
      </Reel>

      <header className="mt-10 flex flex-col gap-2 pt-6 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-display mt-2 text-[2.25rem] leading-none md:text-[2.75rem]">
            The assistant
          </h2>
        </div>
        <p className="text-ink-2 max-w-md text-[14px]">
          Web chat and WhatsApp, one brain. Containment is the share of conversations solved without
          a person.
        </p>
      </header>

      <section
        aria-label="Assistant key figures"
        className="bg-rule grid grid-cols-2 gap-px overflow-hidden rounded-[18px] md:grid-cols-3 xl:grid-cols-5"
      >
        <Kpi
          className="col-span-2 md:col-span-1"
          label="Conversations"
          value={num(bot.conversations)}
          foot={`${num(bot.byChannel.web)} web · ${num(bot.byChannel.whatsapp)} WhatsApp`}
        />
        <Kpi
          label="Bot conversion"
          value={pct(bot.conversion)}
          foot="Chats that ended in a paid booking"
        />
        <Kpi label="Containment" value={pct(bot.containment)} foot="Solved without staff" />
        <Kpi
          label="Hand-offs"
          value={num(bot.handoffs.count)}
          foot={`Median pick-up ${duration(bot.handoffs.medianSeconds)} · p90 ${duration(bot.handoffs.p90Seconds)}`}
        />
        <Kpi label="Voice share" value={pct(bot.voiceShare)} foot="Chats that used the mic" />
        <Kpi
          label="Ratings"
          value={
            bot.ratings && bot.ratings.up + bot.ratings.down
              ? pct(bot.ratings.up / (bot.ratings.up + bot.ratings.down), 0)
              : "None yet"
          }
          foot={
            bot.ratings
              ? `${num(bot.ratings.up)} up · ${num(bot.ratings.down)} down on answers`
              : "Thumbs up or down on answers"
          }
        />
        <Kpi
          label="AI cost"
          value={rupees(bot.aiCostPaise)}
          foot={`${numShort(bot.tokens)} tokens · ₹${(bot.conversations ? bot.aiCostPaise / bot.conversations / 100 : 0).toFixed(2)} a chat`}
        />
        <div className="bg-paper-2 col-span-2 flex flex-col gap-3 p-4 md:col-span-1 md:p-5 xl:col-span-3">
          <span className="micro text-ink-3">Chat booking funnel</span>
          <ol className="mt-3 grid grid-cols-3 gap-3">
            {bot.chatFunnel.map((f, i) => (
              <li key={f.label}>
                <span className="block text-[24px] leading-none font-[700] tracking-[-0.02em] tabular-nums">
                  {num(f.count)}
                </span>
                <span className="text-ink-3 mt-2 block text-[12px]">
                  {f.label}
                  {i > 0 && bot.chatFunnel[0].count
                    ? ` · ${pct(f.count / bot.chatFunnel[0].count)}`
                    : ""}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="grid gap-10 xl:grid-cols-2">
        <Reel
          n="07"
          title="Where bookings come from"
          meta={`${pct(bot.bookings.botShare)} through the assistant`}
        >
          <SplitBar
            caption="Paid bookings by channel"
            parts={[
              {
                label: `Website · ${num(bot.bookings.site.orders)}`,
                value: bot.bookings.site.orders,
              },
              {
                label: `Web chat · ${num(bot.bookings.webChat.orders)}`,
                value: bot.bookings.webChat.orders,
              },
              {
                label: `WhatsApp · ${num(bot.bookings.whatsapp.orders)}`,
                value: bot.bookings.whatsapp.orders,
              },
            ]}
          />
          <dl className="border-rule mt-6 grid grid-cols-3 gap-4 border-t pt-4">
            <Fig label="Site gross" value={rupeesShort(bot.bookings.site.grossPaise)} />
            <Fig label="Chat gross" value={rupeesShort(bot.bookings.webChat.grossPaise)} />
            <Fig label="WhatsApp gross" value={rupeesShort(bot.bookings.whatsapp.grossPaise)} />
          </dl>
          <p className="text-ink-3 mt-4 text-[12px]">
            {num(botOrders)} bookings were made without opening the website.
          </p>
        </Reel>
        <Reel n="08" title="Languages" meta="What customers wrote in">
          <SplitBar
            caption="Conversations by language"
            parts={bot.languages.map((l) => ({
              label: LANG_LABEL[l.language] ?? l.language,
              value: l.count,
            }))}
          />
          <p className="border-rule text-ink-3 mt-6 border-t pt-4 text-[12px]">
            Hinglish and Gujlish are Hindi and Gujarati written in Latin script, often mixed with
            English. The assistant replies in kind.
          </p>
        </Reel>
      </div>

      <div className="grid gap-10 xl:grid-cols-2">
        <Reel n="09" title="Top questions" meta="Most-asked, grouped by wording">
          <RankList
            empty="No conversations in this range."
            items={bot.topQuestions.map((x, i) => ({
              key: `${i}`,
              title: <span lang="und">{x.question}</span>,
              sub: x.intent ? `Intent · ${x.intent.replace(/_/g, " ")}` : undefined,
              value: x.count,
              display: num(x.count),
            }))}
          />
        </Reel>
        <Reel
          n="10"
          title="Failed intents"
          meta="Questions the assistant couldn't answer"
          tone="exit"
        >
          <RankList
            empty="Nothing slipped through. Every question got an answer."
            items={bot.failedIntents.map((x, i) => ({
              key: `${i}`,
              title: <span lang="und">{x.question}</span>,
              value: x.count,
              display: num(x.count),
            }))}
          />
          {bot.failedIntents.length > 0 && (
            <p className="text-ink-3 mt-4 text-[12px]">
              Add these to the FAQ in Bot settings and the assistant will answer them next time.
            </p>
          )}
        </Reel>
      </div>

      <p className="micro border-rule text-ink-3 border-t pt-4">
        Generated {fmtIST(d.generatedAt, "d MMM yyyy, HH:mm:ss")} IST ·{" "}
        {DOW[Number(fmtIST(new Date(), "i")) % 7]}
      </p>
    </div>
  );
}

function Reel({
  n,
  title,
  meta,
  actions,
  children,
  tone,
}: {
  n: string;
  title: string;
  meta?: string;
  actions?: ReactNode;
  children: ReactNode;
  tone?: "exit";
}) {
  return (
    <section aria-labelledby={`reel-${n}`} className="min-w-0">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 items-baseline gap-3">
          {tone === "exit" ? <span className="bg-exit size-2 self-center rounded-full" /> : null}
          <h2
            id={`reel-${n}`}
            className="text-[22px] leading-none font-[700] tracking-[-0.02em] [font-stretch:112%]"
          >
            {title}
          </h2>
          {meta && <span className="micro text-ink-3 hidden truncate sm:inline">{meta}</span>}
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

function Kpi({
  label,
  value,
  delta,
  foot,
  spark,
  className,
}: {
  label: string;
  value: string;
  delta?: number | null;
  foot?: string;
  spark?: number[];
  className?: string;
}) {
  return (
    <div
      className={cx("group bg-paper-2 relative flex min-w-0 flex-col gap-3 p-4 md:p-5", className)}
    >
      <span className="micro text-ink-3">{label}</span>
      <span className="text-[28px] leading-none font-[720] tracking-[-0.03em] [font-stretch:112%] tabular-nums md:text-[34px]">
        {value}
      </span>
      <span className="text-ink-3 flex min-h-4 flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
        {delta != null && Number.isFinite(delta) && <Delta value={delta} />}
        {delta != null && <span>vs previous</span>}
        {foot && <span className="basis-full">{foot}</span>}
      </span>
      {spark && spark.length > 1 && (
        <Sparkline
          values={spark}
          className="absolute right-5 bottom-5 hidden h-7 w-20 opacity-60 transition-opacity group-hover:opacity-100 2xl:block"
        />
      )}
    </div>
  );
}

function Fig({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="micro text-ink-3">{label}</dt>
      <dd className="text-[21px] leading-none font-[680] tabular-nums">{value}</dd>
    </div>
  );
}

/** Every hall in the building as its real seat plan, lit from the front by the share of seats sold. */
function Building({
  rows,
  screens,
  names,
}: {
  names: Map<string, string>;
  rows: {
    id: string;
    name: string;
    cinema: string;
    sold: number;
    capacity: number;
    rate: number;
  }[];
  screens: { id: string; layout: ScreenLayout }[];
}) {
  const plan = new Map(screens.map((s) => [s.id, s.layout]));
  const cinemas = [...new Set(rows.map((r) => r.cinema))].sort();
  return (
    <div className="grid gap-x-10 gap-y-9 xl:grid-cols-2">
      {cinemas.map((c) => (
        <div key={c}>
          <h3 className="text-ink-2 text-[14px] font-[600]">{names.get(c) ?? c}</h3>
          <ul className="mt-4 grid grid-cols-3 items-end gap-x-6 gap-y-6 sm:grid-cols-4 xl:grid-cols-5">
            {rows
              .filter((r) => r.cinema === c)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((r) => {
                const layout = plan.get(r.id);
                return (
                  <li key={r.id} className="min-w-0">
                    {layout && <SoldPlan layout={layout} rate={r.rate} />}
                    <span className="mt-2.5 block truncate text-[13.5px] font-[600]">{r.name}</span>
                    <span
                      className={cx(
                        "text-[13px] tabular-nums",
                        r.rate >= 0.8 ? "text-amber" : "text-ink-3",
                      )}
                    >
                      {pct(r.rate, r.rate < 0.1 ? 1 : 0)} sold
                    </span>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function SoldPlan({ layout, rate }: { layout: ScreenLayout; rate: number }) {
  const seats = layout.rows.flatMap((r, y) => r.seats.map((s) => ({ x: s.col, y })));
  const lit = Math.max(rate > 0 ? 1 : 0, Math.round(seats.length * rate));
  const mid = (layout.columns - 1) / 2;
  const back = (layout.rows.length - 1) * 0.65;
  const order = seats
    .map((s, i) => ({ i, d: Math.abs(s.x - mid) + Math.abs(s.y - back) * 1.4 }))
    .sort((a, b) => a.d - b.d);
  const on = new Set(order.slice(0, lit).map((o) => o.i));
  return (
    <svg
      viewBox={`-1 -2 ${layout.columns + 1} ${layout.rows.length + 2.5}`}
      aria-hidden
      className="block h-auto w-full"
    >
      <path
        d={`M${layout.columns * 0.12} -0.9 Q ${mid} -1.9 ${layout.columns * 0.85} -0.9`}
        fill="none"
        stroke="var(--color-fg-3)"
        strokeWidth="0.28"
      />
      {seats.map((s, i) => (
        <rect
          key={i}
          x={s.x - 0.36}
          y={s.y}
          width="0.72"
          height="0.66"
          rx="0.2"
          fill={on.has(i) ? "var(--color-amber)" : "var(--color-bg-3)"}
        />
      ))}
    </svg>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading the house report">
      <Skeleton className="h-3 w-48" />
      <Skeleton className="mt-4 h-12 w-96 max-w-full" />
      <div className="bg-rule mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-[18px] md:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="bg-paper p-5">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-4 h-8 w-28" />
          </div>
        ))}
      </div>
      <Skeleton className="mt-10 h-72 w-full" />
    </div>
  );
}
