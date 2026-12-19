import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getPlan } from "@/app/api/chat/friends";
import { PlanView } from "@/components/chat/friends";
import { Container, Page } from "@/components/site/page";
import { Skeleton } from "@/components/ui";
import { getSessionId } from "@/lib/http";
import { isLocale, type Locale } from "@/lib/i18n";
import { getChatMessages } from "@/messages/chat";

export const metadata: Metadata = { title: "Shared plan", robots: { index: false } };

export default async function Plan({ params }: PageProps<"/[locale]/plan/[id]">) {
  return (
    <Page>
      <Container>
        <Suspense
          fallback={<Skeleton className="mx-auto mt-8 h-[520px] max-w-[640px] rounded-[22px]" />}
        >
          <Body params={params} />
        </Suspense>
      </Container>
    </Page>
  );
}

async function Body({ params }: { params: PageProps<"/[locale]/plan/[id]">["params"] }) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !/^[a-f0-9]{12}$/.test(id)) notFound();
  const [t, plan] = await Promise.all([getChatMessages(locale), getPlan(id, await getSessionId())]);
  if (!plan) return <p className="text-fg-2 pt-16 text-center">{t.friends.notFound}</p>;
  return <PlanView initial={plan} t={t} locale={locale as Locale} />;
}
