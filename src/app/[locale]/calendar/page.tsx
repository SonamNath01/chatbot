import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { fmtRuntime } from "@/components/poster";
import { AlertForm } from "@/components/site/alert-form";
import { films } from "@/components/site/data";
import { RemindButton } from "@/components/site/home/remind";
import { Container, Page, PageHead } from "@/components/site/page";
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
        <Suspense fallback={<Skeleton className="mt-10 h-[60vh] rounded-[22px]" />}>
          <Body locale={locale} t={t} />
        </Suspense>
      </Container>
    </Page>
  );
}

const days = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

async function Body({ locale, t }: { locale: Locale; t: SiteMessages }) {
  await connection();
  const today = istDateKey();
  const all = await films();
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
  return (
    <div className="mt-10 grid gap-[clamp(40px,5vw,72px)]">
      {upcoming.length === 0 && <p className="text-fg-2">{c.empty}</p>}
      {[...months].map(([k, list]) => (
        <section key={k} aria-labelledby={`m-${k}`}>
          <h2 id={`m-${k}`} className="h2 mb-4">
            {monthYear(`${k}-15`, locale)}
          </h2>
          <ul className="grid gap-3">
            {list.map((f) => {
              const n = days(today, f.releaseDate);
              return (
                <li
                  key={f.id}
                  className="group bg-bg-1 rim hover:bg-bg-2 relative grid grid-cols-[64px_1fr_auto] items-center gap-3.5 rounded-[22px] p-3 transition-colors duration-300 sm:grid-cols-[72px_160px_1fr_auto] sm:gap-5 sm:p-4"
                >
                  <div className="bg-bg-2 flex h-[72px] flex-col items-center justify-center rounded-[16px]">
                    <span className="text-[26px] leading-none font-[780] [font-stretch:115%] tabular-nums">
                      {Number(f.releaseDate.slice(8))}
                    </span>
                    <span className="text-fg-3 mt-1 text-[12.5px] font-[600]">
                      {dayMonth(f.releaseDate, locale).replace(/^\d+\s*/, "")}
                    </span>
                  </div>
                  <div className="relative hidden aspect-video overflow-hidden rounded-[12px] sm:block">
                    <Image
                      src={backdropUrl(f)}
                      alt=""
                      fill
                      sizes="160px"
                      className="object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[18px] leading-tight font-[680] tracking-[-0.01em] [font-stretch:108%]">
                      <Link
                        href={`/${locale}/movies/${f.slug}`}
                        className="rounded-[10px] after:absolute after:inset-0 after:content-['']"
                      >
                        {f.title}
                      </Link>
                    </h3>
                    <p className="text-fg-2 mt-1 text-[14px]">
                      {[
                        f.languages.map((l) => tr(t.langs, l)).join(", "),
                        f.certificate,
                        fmtRuntime(f.runtimeMin),
                      ].join(" · ")}
                    </p>
                    <p className="text-amber mt-1 text-[13.5px] font-[600]">
                      {n <= 0 ? c.justOut : n === 1 ? c.tomorrow : fmt(c.inDays, { n })}
                    </p>
                  </div>
                  <div className="relative z-[1]">
                    <RemindButton
                      filmId={f.id}
                      title={f.title}
                      t={t.home}
                      alert={t.more.alert}
                      locale={locale}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {fresh.length > 0 && (
        <section aria-labelledby="fresh">
          <h2 id="fresh" className="h2">
            {c.justOut}
          </h2>
          <p className="text-fg-2 mt-1.5 text-[15px]">{c.justOutLead}</p>
          <ul className="mt-4 flex flex-wrap gap-2">
            {fresh.map((f) => (
              <li key={f.id}>
                <Link
                  href={`/${locale}/movies/${f.slug}`}
                  className="bg-fg/8 hover:bg-fg/14 inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14.5px] font-[580] transition-[background-color,transform] active:scale-95"
                >
                  {f.title}
                  <span className="text-fg-3">{dayMonth(f.releaseDate, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section
        aria-labelledby="classics"
        className="bg-bg-1 rim rounded-[22px] p-[clamp(20px,3vw,40px)]"
      >
        <h2 id="classics" className="h2">
          {c.classicsTitle}
        </h2>
        <p className="text-fg-2 mt-1.5 max-w-xl text-[15px]">{c.classicsLead}</p>
        {classics.length > 0 ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {classics.map((f) => (
              <li key={f.id}>
                <Link
                  href={`/${locale}/movies/${f.slug}`}
                  className="bg-fg/8 hover:bg-fg/14 inline-flex h-10 items-center rounded-full px-4 text-[14.5px] font-[580] transition-colors"
                >
                  {f.title}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-fg-3 mt-4 max-w-xl text-[14.5px]">{c.classicsEmpty}</p>
        )}
        <div className="max-w-md">
          <AlertForm
            kind="re_release"
            consentText={t.more.alert.consentClassics}
            locale={locale}
            t={t.more.alert}
          />
        </div>
      </section>
    </div>
  );
}
