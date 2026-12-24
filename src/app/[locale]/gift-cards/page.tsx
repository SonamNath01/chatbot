import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BuyGiftCard, GiftBalance, GiftCard } from "@/components/account/gift-cards";
import { AccountShell } from "@/components/account/shell";
import { SignIn } from "@/components/account/sign-in";
import { getProfile } from "@/lib/account/profile";
import { currentPhone } from "@/lib/account/session";
import { isLocale, type Locale } from "@/lib/i18n";
import { getAccountMessages, type AccountMessages } from "@/messages/account";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/gift-cards">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getAccountMessages(locale);
  return { title: t.gift.title, description: t.gift.lede };
}

export default async function GiftCardsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/gift-cards">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getAccountMessages(locale);
  return (
    <AccountShell>
      <div className="bk-split">
        <div>
          <p className="bk-kicker">Max Cinema</p>
          <h1 className="bk-display">{t.gift.title}</h1>
          <p className="bk-lede">{t.gift.lede}</p>
        </div>
        <Suspense
          fallback={<span aria-busy="true" className="bk-bone block h-96! rounded-[22px]!" />}
        >
          <Buy locale={locale} t={t} />
        </Suspense>
        <div className="mx-check max-w-md">
          <Suspense fallback={<GiftBalance t={t} />}>
            <Balance t={t} searchParams={searchParams} />
          </Suspense>
        </div>
      </div>
    </AccountShell>
  );
}

async function Buy({ locale, t }: { locale: Locale; t: AccountMessages }) {
  const phone = await currentPhone();
  if (!phone)
    return (
      <div className="mx-object">
        <GiftCard title={t.gift.title} />
        <SignIn t={t} title={t.gift.signInFirst} />
      </div>
    );
  const profile = await getProfile(phone);
  return <BuyGiftCard locale={locale} t={t} fromName={profile?.name ?? null} />;
}

async function Balance({
  t,
  searchParams,
}: {
  t: AccountMessages;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { code } = await searchParams;
  return <GiftBalance t={t} initial={typeof code === "string" ? code.slice(0, 24) : undefined} />;
}
