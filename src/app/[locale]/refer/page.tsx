import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { inr } from "@/components/booking/format";
import { ReferActions } from "@/components/account/plans";
import { AccountShell } from "@/components/account/shell";
import { SignIn } from "@/components/account/sign-in";
import { getAccountSettings } from "@/lib/account/config";
import { ensureProfile } from "@/lib/account/profile";
import { currentPhone } from "@/lib/account/session";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { appUrl } from "@/lib/whatsapp/outbound";
import { getAccountMessages, type AccountMessages } from "@/messages/account";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/refer">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getAccountMessages(locale);
  return { title: t.refer.title };
}

export default function ReferPage(props: PageProps<"/[locale]/refer">) {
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

async function Content({ params, searchParams }: PageProps<"/[locale]/refer">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, s] = await Promise.all([getAccountMessages(locale), getAccountSettings()]);
  return (
    <>
      <div className="bk-split">
        <div>
          <p className="bk-kicker">Max Cinema</p>
          <h1 className="bk-display">{t.refer.title}</h1>
          <p className="bk-lede">
            {fmt(t.refer.lede, { amount: inr(s.club.referralRewardPaise) })}
          </p>
        </div>
        <Suspense
          fallback={<span aria-busy="true" className="bk-bone block h-56! rounded-[22px]!" />}
        >
          <Refer
            locale={locale}
            t={t}
            rewardPaise={s.club.referralRewardPaise}
            searchParams={searchParams}
          />
        </Suspense>
      </div>
    </>
  );
}

async function Refer({
  locale,
  t,
  rewardPaise,
  searchParams,
}: {
  locale: Locale;
  t: AccountMessages;
  rewardPaise: number;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [phone, sp] = await Promise.all([currentPhone(), searchParams]);
  if (!phone) return <SignIn t={t} title={t.refer.signIn} />;
  const profile = await ensureProfile(phone);
  return (
    <ReferActions
      t={t}
      code={profile.referralCode}
      rewardPaise={rewardPaise}
      shareUrl={`${appUrl()}/${locale}/refer?code=${profile.referralCode}`}
      initial={
        typeof sp.code === "string" && sp.code !== profile.referralCode
          ? sp.code.slice(0, 16)
          : undefined
      }
      canClaim={!profile.referredBy}
    />
  );
}
