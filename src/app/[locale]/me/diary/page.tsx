import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { inr, showDate, showTime } from "@/components/booking/format";
import { AccountShell } from "@/components/account/shell";
import { SignIn } from "@/components/account/sign-in";
import { ButtonLink, EmptyState } from "@/components/ui";
import { getAccountSettings } from "@/lib/account/config";
import { diaryFor, monthKey, prevMonthKey } from "@/lib/account/diary";
import { balances } from "@/lib/account/ledger";
import { currentPhone } from "@/lib/account/session";
import { fmt, INTL_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { addDaysKey } from "@/lib/time";
import { getAccountMessages } from "@/messages/account";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/me/diary">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getAccountMessages(locale);
  return { title: t.diary.title, robots: { index: false } };
}

export default async function DiaryPage({ params, searchParams }: PageProps<"/[locale]/me/diary">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <AccountShell>
      <Suspense
        fallback={<span aria-busy="true" className="bk-bone block h-16! w-[min(520px,80%)]!" />}
      >
        <Diary locale={locale} searchParams={searchParams} />
      </Suspense>
    </AccountShell>
  );
}

async function Diary({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [t, phone, sp] = await Promise.all([
    getAccountMessages(locale),
    currentPhone(),
    searchParams,
  ]);
  const d = t.diary;
  if (!phone)
    return (
      <div className="bk-split">
        <div>
          <p className="bk-kicker">{t.myMax}</p>
          <h1 className="bk-display">{d.title}</h1>
          <p className="bk-lede">{t.signIn.lede}</p>
        </div>
        <SignIn t={t} />
      </div>
    );
  const current = monthKey();
  const asked = typeof sp.m === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m) ? sp.m : current;
  const key = asked > current ? current : asked;
  const next = addDaysKey(`${key}-28`, 5).slice(0, 7);
  const [diary, bal, s] = await Promise.all([
    diaryFor(phone, key),
    balances(phone),
    getAccountSettings(),
  ]);
  const label = new Date(`${key}-15T00:00:00Z`).toLocaleString(INTL_LOCALE[locale], {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const tiles = [
    [d.films, String(diary.entries.length)],
    [d.hours, (diary.minutes / 60).toFixed(diary.minutes % 60 ? 1 : 0)],
    [d.topCinema, diary.topCinema ?? "–"],
    [d.topGenre, diary.topGenre ?? "–"],
  ];
  return (
    <>
      <p className="bk-kicker">
        <Link href={`/${locale}/me`} className="hover:text-fg transition-colors">
          {t.myMax}
        </Link>
      </p>
      <div className="mx-head">
        <h1 className="bk-display">{fmt(d.month, { month: label })}</h1>
        <nav className="flex gap-2" aria-label={d.title}>
          <Link
            href={`/${locale}/me/diary?m=${prevMonthKey(key)}`}
            className="bk-pill"
            aria-label={d.prev}
          >
            <svg
              viewBox="0 0 24 24"
              className="size-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden
            >
              <path d="m15 6-6 6 6 6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {d.prev}
          </Link>
          {key < current && (
            <Link href={`/${locale}/me/diary?m=${next}`} className="bk-pill" aria-label={d.next}>
              {d.next}
              <svg
                viewBox="0 0 24 24"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden
              >
                <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
          )}
        </nav>
      </div>
      <div className="mx-stats">
        {tiles.map(([k, v]) => (
          <div key={k} className="mx-stat">
            <span>{k}</span>
            <b data-text={/^[\d.–]+$/.test(v) ? undefined : ""}>{v}</b>
          </div>
        ))}
      </div>
      {bal.points > 0 && (
        <p className="mx-nudge">
          {fmt(d.nudge, {
            points: bal.points.toLocaleString("en-IN"),
            amount: inr(bal.points * s.club.pointValuePaise),
          })}
        </p>
      )}
      {diary.entries.length ? (
        <ul className="mx-diary">
          {diary.entries.map((e) => (
            <li key={e.bookingId}>
              <Link href={`/${locale}/movies/${e.film.slug}`}>
                <span className="mx-day">
                  {new Date(e.startsAt).toLocaleString("en-IN", {
                    day: "numeric",
                    timeZone: "Asia/Kolkata",
                  })}
                </span>
                <span className="mx-poster">
                  <Image
                    src={e.film.posterUrl}
                    alt=""
                    fill
                    sizes="140px"
                    className="object-cover"
                    unoptimized={!e.film.posterUrl.startsWith("https://image.tmdb.org/")}
                  />
                </span>
                <span>
                  <b>{e.film.title}</b>
                  <small>
                    {showDate(e.startsAt, locale)}, {showTime(e.startsAt)}
                  </small>
                  <small>
                    {e.cinema}, {fmt(d.seats, { n: e.seats })}
                  </small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          art="projector"
          title={d.empty}
          body={d.emptyBody}
          action={
            <ButtonLink href={`/${locale}/movies`} variant="accent">
              {t.bookings.browse}
            </ButtonLink>
          }
        />
      )}
    </>
  );
}
