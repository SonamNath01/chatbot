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
    <div className="grid gap-x-[clamp(32px,6vw,110px)] gap-y-14 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div>
        <h1 className="unsqueeze text-[clamp(52px,7.4vw,136px)] leading-[0.88] font-[820] tracking-[-0.05em] [font-stretch:125%]">
          {c.title}
        </h1>
        <p className="text-fg-2 mt-5 max-w-[42ch] text-[clamp(17px,1.25vw,20px)] leading-relaxed">
          {c.lede}
        </p>
        <dl className="mt-[clamp(32px,4vw,60px)]">
          {tiles.map(([k, v, line]) => (
            <div
              key={k}
              className="grid grid-cols-[clamp(120px,17vw,250px)_1fr] items-center gap-6 border-t border-[var(--color-line)] py-5"
            >
              <dt className="sr-only">{k}</dt>
              <dd
                aria-hidden
                className="text-[clamp(46px,5.2vw,92px)] leading-[0.9] font-[820] tracking-[-0.06em] [font-stretch:125%]"
              >
                {v}
              </dd>
              <dd className="text-[clamp(16px,1.25vw,20px)] leading-snug font-[560]">{line}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="lg:sticky lg:top-28 lg:self-start">
        <Suspense
          fallback={<span aria-busy="true" className="bk-bone block h-40! rounded-[5px]!" />}
        >
          <Yours locale={locale} t={t} pointValuePaise={s.club.pointValuePaise} />
        </Suspense>
      </div>
    </div>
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
