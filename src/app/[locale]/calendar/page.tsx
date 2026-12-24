import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { fmtRuntime } from "@/components/poster";
import { AlertForm } from "@/components/site/alert-form";
import { filmIndex, films } from "@/components/site/data";
import { RemindButton } from "@/components/site/home/remind";
import { Icon } from "@/components/site/icons";
import { Container, Page, PageHead } from "@/components/site/page";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import type { Film } from "@/lib/catalog";
import { dayMonth, monthYear } from "@/lib/catalog/format";
import { backdropUrl } from "@/lib/catalog/urls";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { addDaysKey, istDateKey } from "@/lib/time";
import { getSiteMessages, tr, type SiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/calendar">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.calendar.title, description: t.more.calendar.lead };
}

export default async function CalendarPage({ params }: PageProps<"/[locale]/calendar">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getSiteMessages(locale);
  return (
    <Page>
      <Container>
        <PageHead title={t.more.calendar.title} lead={t.more.calendar.lead} />
        <Suspense fallback={<Skeleton className="mt-10 h-[60vh] rounded-[5px]" />}>
          <Body locale={locale} t={t} />
        </Suspense>
      </Container>
    </Page>
  );
}

const days = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** The month as a wall of windows: a day is lit by the film that opens on it. */
function Month({
  month,
  films,
  today,
  locale,
  t,
}: {
  month: string;
  films: Film[];
  today: string;
  locale: Locale;
  t: SiteMessages;
}) {
  const first = new Date(`${month}-01T00:00:00Z`);
  const lead = (first.getUTCDay() + 6) % 7;
  const from = today.startsWith(month)
    ? Math.max(1, +today.slice(8) - ((lead + +today.slice(8) - 1) % 7))
    : 1;
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return (
    <div>
      <div aria-hidden className="text-fg-3 grid grid-cols-7 gap-1 pb-2 text-[13px] font-[560]">
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <span key={d} className="ps-1.5">
            {t.days[d]}
          </span>
        ))}
      </div>
      <ul className="grid grid-cols-7 gap-1">
        {Array.from({ length: last - from + 1 }, (_, i) => {
          const day = from + i;
          const key = `${month}-${String(day).padStart(2, "0")}`;
          const opening = films.filter((f) => f.releaseDate === key);
          const start = i === 0 ? { gridColumnStart: ((lead + day - 1) % 7) + 1 } : undefined;
          const box = "relative block aspect-square rounded-[4px] p-1.5 text-[14px]";
          if (!opening.length)
            return (
              <li
                key={key}
                aria-hidden
                style={start}
                className={cn(
                  box,
                  key === today
                    ? "text-fg shadow-[inset_0_0_0_1.5px_var(--color-fg-2)]"
                    : key < today
                      ? "text-fg-3/60"
                      : "bg-bg-1 text-fg-3",
                )}
              >
                {day}
              </li>
            );
          return (
            <li key={key} style={start}>
              <a
                href={`#${opening[0].slug}`}
                aria-label={`${dayMonth(key, locale)}: ${opening.map((f) => f.title).join(", ")}`}
                className={cn(
                  box,
                  "group overflow-hidden font-[720] shadow-[0_8px_26px_-6px_rgb(243_182_91/0.5)]",
                )}
              >
                <Image
                  src={backdropUrl(opening[0])}
                  alt=""
                  fill
                  sizes="90px"
                  className="object-cover transition-transform duration-700 group-hover:scale-110"
                />
                <span
                  aria-hidden
                  className="absolute inset-0 bg-[linear-gradient(150deg,rgb(8_8_7/0.82),transparent_62%)]"
                />
                <span className="relative">{day}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

async function Body({ locale, t }: { locale: Locale; t: SiteMessages }) {
  await connection();
  const today = istDateKey();
  const [all, index] = await Promise.all([films(), filmIndex(today)]);
  const c = t.more.calendar;
  const upcoming = all
    .filter((f) => f.status === "coming_soon" || f.releaseDate > today)
    .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
  const months = new Map<string, Film[]>();
  for (const f of upcoming) {
    const k = f.releaseDate.slice(0, 7);
    months.set(k, [...(months.get(k) ?? []), f]);
  }
  const fresh = all.filter(
    (f) =>
      f.status === "now_showing" &&
      f.releaseDate <= today &&
      f.releaseDate >= addDaysKey(today, -14),
  );
  const classics = all.filter((f) => f.isReRelease);
  const titles = (list: Film[], date: boolean) => (
    <ul className="mt-4">
      {list.map((f) => (
        <li key={f.id} className="border-t border-[var(--color-line)]">
          <Link
            href={`/${locale}/movies/${f.slug}`}
            className="hover:text-amber flex min-h-13 items-center justify-between gap-5 py-2 text-[17px] font-[620] transition-colors"
          >
            {f.title}
            {date && (
              <span className="text-fg-2 shrink-0 text-[14.5px] font-[500]">
                {dayMonth(f.releaseDate, locale)}
              </span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <>
      {upcoming.length === 0 && <p className="text-fg-2 mt-10">{c.empty}</p>}
      {[...months].map(([k, list]) => (
        <section
          key={k}
          aria-labelledby={`m-${k}`}
          className="grid gap-x-[clamp(32px,5vw,110px)] gap-y-9 pt-[clamp(48px,6vw,104px)] lg:grid-cols-[clamp(330px,29vw,560px)_1fr]"
        >
          <div className="self-start max-lg:max-w-[480px] max-sm:max-w-none lg:sticky lg:top-24">
            <h2 id={`m-${k}`} className="font-display text-display-m mb-5">
              {monthYear(`${k}-15`, locale)}
            </h2>
            <Month month={k} films={list} today={today} locale={locale} t={t} />
          </div>
          <ul className="grid content-start gap-[clamp(28px,2.6vw,48px)]">
            {list.map((f) => {
              const n = days(today, f.releaseDate);
              return (
                <li
                  key={f.id}
                  id={f.slug}
                  className="group relative grid scroll-mt-24 items-center gap-x-[clamp(20px,2.4vw,44px)] gap-y-4 sm:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]"
                >
                  <div className="screen-edge bg-bg-2 relative aspect-[1.85] overflow-hidden group-target:shadow-[0_0_0_2px_var(--color-amber),0_24px_70px_-18px_rgb(243_182_91/0.55)]">
                    <Image
                      src={backdropUrl(f)}
                      alt=""
                      fill
                      sizes="(min-width: 1024px) 36vw, (min-width: 640px) 50vw, 100vw"
                      className="object-cover transition-transform duration-[1.2s] ease-[var(--ease-out)] group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="min-w-0 max-sm:pe-14">
                    <p className="text-[15px] font-[620]">
                      {dayMonth(f.releaseDate, locale)}
                      <span className="text-amber">
                        {" · "}
                        {n <= 0 ? c.justOut : n === 1 ? c.tomorrow : fmt(c.inDays, { n })}
                      </span>
                    </p>
                    <h3 className="mt-1.5 text-[clamp(23px,2.1vw,40px)] leading-[1.06] font-[760] tracking-[-0.025em] text-balance [font-stretch:114%]">
                      <Link
                        href={`/${locale}/movies/${f.slug}`}
                        className="after:absolute after:inset-0 after:content-['']"
                      >
                        {f.title}
                      </Link>
                    </h3>
                    <p className="text-fg-2 mt-2 text-[15px]">
                      {[
                        f.languages.map((l) => tr(t.langs, l)).join(", "),
                        f.certificate,
                        fmtRuntime(f.runtimeMin),
                      ].join(" · ")}
                    </p>
                    {n > 0 ? (
                      <div className="z-[1] w-fit max-sm:absolute max-sm:end-0 max-sm:bottom-3 sm:relative sm:mt-4">
                        <RemindButton
                          filmId={f.id}
                          title={f.title}
                          t={t.home}
                          alert={t.more.alert}
                          locale={locale}
                          className="h-11 max-[600px]:w-11"
                        />
                      </div>
                    ) : (
                      !!index[f.id]?.dates.length && (
                        <Link
                          href={`/${locale}/movies/${f.slug}#showtimes`}
                          className="bg-fg relative z-[1] mt-4 inline-flex h-11 items-center gap-2 rounded-full px-5 text-[15px] font-[620] text-[#0d0c0b] transition-colors hover:bg-white"
                        >
                          <Icon name="ticket" className="size-[18px]" />
                          {t.more.films.book}
                        </Link>
                      )
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <div className="grid gap-x-[clamp(32px,6vw,120px)] gap-y-16 pt-[clamp(72px,9vw,140px)] lg:grid-cols-2">
        <section aria-labelledby="classics">
          <h2 id="classics" className="font-display text-display-m">
            {c.classicsTitle}
          </h2>
          <p className="text-fg-2 mt-3 max-w-[52ch] text-[16px]">
            {classics.length ? c.classicsLead : c.classicsEmpty}
          </p>
          {classics.length > 0 && titles(classics, false)}
          <div className="mt-8 max-w-md">
            <AlertForm
              kind="re_release"
              consentText={t.more.alert.consentClassics}
              locale={locale}
              t={t.more.alert}
            />
          </div>
        </section>
        {fresh.length > 0 && (
          <section aria-labelledby="fresh">
            <h2 id="fresh" className="font-display text-display-m">
              {c.justOut}
            </h2>
            <p className="text-fg-2 mt-3 text-[16px]">{c.justOutLead}</p>
            {titles(fresh, true)}
          </section>
        )}
      </div>
    </>
  );
}
