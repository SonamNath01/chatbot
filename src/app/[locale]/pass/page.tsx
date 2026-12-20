import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { inr, showDate } from "@/components/booking/format";
import { PassActions } from "@/components/account/plans";
import { AccountShell } from "@/components/account/shell";
import { SignIn } from "@/components/account/sign-in";
import { getAccountSettings, type AccountSettings } from "@/lib/account/config";
import { passFilmsLeft } from "@/lib/account/ledger";
import { getProfile } from "@/lib/account/profile";
import { currentPhone } from "@/lib/account/session";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { getAccountMessages, type AccountMessages } from "@/messages/account";

export async function generateMetadata({ params }: PageProps<"/[locale]/pass">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getAccountMessages(locale);
  return { title: t.pass.title, description: t.pass.lede };
}

export default function PassPage(props: PageProps<"/[locale]/pass">) {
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

async function Content({ params }: PageProps<"/[locale]/pass">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, s] = await Promise.all([getAccountMessages(locale), getAccountSettings()]);
  const p = t.pass;
  const vars = {
    percent: s.pass.memberPercent,
    films: s.pass.filmsPerMonth,
    cap: inr(s.pass.capPaise),
  };
  return (
    <>
      <div className="bk-split">
        <div>
          <p className="bk-kicker">Max Cinema</p>
          <h1 className="bk-display">{p.title}</h1>
          <p className="bk-lede">{p.lede}</p>
          <p className="mx-code mt-10 text-[clamp(28px,3.4vw,44px)]!">
            {fmt(p.price, { amount: inr(s.pass.pricePaise) })}
          </p>
          <ul className="mx-perks">
            {p.perks.map((line) => (
              <li key={line}>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden
                >
                  <path d="m5 12.5 4.5 4.5L19 7.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                {fmt(line, vars)}
              </li>
            ))}
          </ul>
          <p className="text-fg-3 mt-6 max-w-[52ch] text-sm">{p.note}</p>
        </div>
        <Suspense
          fallback={<span aria-busy="true" className="bk-bone block h-56! rounded-[22px]!" />}
        >
          <Membership locale={locale} t={t} s={s} />
        </Suspense>
      </div>
    </>
  );
}

async function Membership({
  locale,
  t,
  s,
}: {
  locale: Locale;
  t: AccountMessages;
  s: AccountSettings;
}) {
  const p = t.pass;
  const phone = await currentPhone();
  if (!phone) return <SignIn t={t} title={p.signIn} />;
  const profile = await getProfile(phone);
  const pass = profile?.pass ?? null;
  const live = !!pass && pass.status !== "expired" && new Date(pass.renewsAt) > new Date();
  const until = pass ? showDate(pass.renewsAt, locale) : null;
  const left = live ? await passFilmsLeft(phone, s) : 0;
  return (
    <div className="bk-card-panel self-start">
      {live && (
        <>
          <h2 className="bk-h3">
            {fmt(pass!.status === "cancelled" ? p.cancelled : p.active, { date: until! })}
          </h2>
          <p className="text-fg-2 mt-2">{fmt(p.filmsLeft, { n: left })}</p>
        </>
      )}
      {!live && (
        <>
          <h2 className="bk-h3">{p.title}</h2>
          <p className="text-fg-2 mt-2">{fmt(p.price, { amount: inr(s.pass.pricePaise) })}</p>
        </>
      )}
      <div className="mt-6">
        <PassActions
          t={t}
          pricePaise={s.pass.pricePaise}
          live={live}
          cancelled={pass?.status === "cancelled"}
          until={until}
        />
      </div>
    </div>
  );
}
