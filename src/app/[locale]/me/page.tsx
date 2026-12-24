import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { EmptySeat } from "@/components/account/empty-seat";
import { MyMax } from "@/components/account/my-max";
import { AccountShell } from "@/components/account/shell";
import { SignIn } from "@/components/account/sign-in";
import { myMax } from "@/lib/account/overview";
import { currentPhone } from "@/lib/account/session";
import { isLocale, type Locale } from "@/lib/i18n";
import { getAccountMessages } from "@/messages/account";

export async function generateMetadata({ params }: PageProps<"/[locale]/me">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getAccountMessages(locale);
  return { title: t.myMax, description: t.meta, robots: { index: false } };
}

export default async function MePage({ params }: PageProps<"/[locale]/me">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return (
    <AccountShell bare>
      <Suspense fallback={<MeSkeleton />}>
        <Me locale={locale} />
      </Suspense>
    </AccountShell>
  );
}

async function Me({ locale }: { locale: Locale }) {
  const [t, phone] = await Promise.all([getAccountMessages(locale), currentPhone()]);
  if (!phone)
    return (
      <EmptySeat>
        <div>
          <p className="bk-kicker">{t.myMax}</p>
          <h1 className="bk-display">{t.signIn.title}</h1>
          <p className="bk-lede">{t.signIn.lede}</p>
        </div>
        <SignIn t={t} />
      </EmptySeat>
    );
  return <MyMax data={await myMax(phone)} locale={locale} t={t} />;
}

function MeSkeleton() {
  return (
    <div aria-busy="true" className="bk-wrap">
      <span className="bk-bone block h-5! w-40!" />
      <span className="bk-bone mt-5 block h-16! w-[min(520px,80%)]!" />
      <div className="mx-stats">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="bk-bone m-4 block h-16!" />
        ))}
      </div>
    </div>
  );
}
