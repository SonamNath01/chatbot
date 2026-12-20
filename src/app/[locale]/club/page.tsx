import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { inr } from "@/components/booking/format";
import { AccountShell } from "@/components/account/shell";
import { SignIn } from "@/components/account/sign-in";
import { getAccountSettings } from "@/lib/account/config";
import { balances } from "@/lib/account/ledger";
import { getProfile } from "@/lib/account/profile";
import { currentPhone } from "@/lib/account/session";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { getAccountMessages, type AccountMessages } from "@/messages/account";

export async function generateMetadata({ params }: PageProps<"/[locale]/club">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getAccountMessages(locale);
  return { title: t.club.title, description: t.club.lede };
}

export default function ClubPage(props: PageProps<"/[locale]/club">) {
  return (
    <AccountShell>
      <Suspense
        fallback={<span aria-busy="true" className="bk-bone block h-16! w-[min(520px,80%)]!" />}
      >
        <Content {...props} />
      </Suspense>
    </AccountShell>
  );
}

async function Content({ params }: PageProps<"/[locale]/club">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, s] = await Promise.all([getAccountMessages(locale), getAccountSettings()]);
  const c = t.club;
  const tiles = [
    [c.earn, String(s.club.earnPer100), fmt(c.earnLine, { n: s.club.earnPer100 })],
    [
      c.spend,
      inr(s.club.pointValuePaise),
      fmt(c.spendLine, { amount: inr(s.club.pointValuePaise) }),
    ],
    [c.birthday, String(s.club.birthdayPoints), fmt(c.birthdayLine, { n: s.club.birthdayPoints })],
  ];
  return (
    <>
      <p className="bk-kicker">Max Cinema</p>
      <h1 className="bk-display">{c.title}</h1>
      <p className="bk-lede">{c.lede}</p>
      <div className="mx-stats lg:grid-cols-3!">
        {tiles.map(([k, v, line]) => (
          <div key={k} className="mx-stat">
            <span>{k}</span>
            <b>{v}</b>
            <small>{line}</small>
          </div>
        ))}
      </div>
      <div className="mt-12 max-w-xl">
        <Suspense
          fallback={<span aria-busy="true" className="bk-bone block h-40! rounded-[22px]!" />}
        >
          <Yours locale={locale} t={t} pointValuePaise={s.club.pointValuePaise} />
        </Suspense>
      </div>
    </>
  );
}

async function Yours({
  locale,
  t,
  pointValuePaise,
}: {
  locale: Locale;
  t: AccountMessages;
  pointValuePaise: number;
}) {
  const c = t.club;
  const phone = await currentPhone();
  if (!phone) return <SignIn t={t} title={c.joinCta} />;
  const [bal, profile] = await Promise.all([balances(phone), getProfile(phone)]);
  return (
    <div className="bk-card-panel">
      <h2 className="bk-h3">{fmt(c.yours, { n: bal.points.toLocaleString("en-IN") })}</h2>
      <p className="text-fg-2 mt-2">
        {fmt(c.worth, { amount: inr(bal.points * pointValuePaise) })}
      </p>
      <p className="text-fg-3 mt-4 text-sm">{c.automatic}</p>
      {!profile?.birthday && (
        <Link href={`/${locale}/me`} className="bk-pill mt-6">
          {c.setBirthday}
        </Link>
      )}
    </div>
  );
}
