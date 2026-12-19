import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getPoll } from "@/app/api/chat/friends";
import { PollView } from "@/components/chat/friends";
import { Container, Page } from "@/components/site/page";
import { Skeleton } from "@/components/ui";
import { getSessionId } from "@/lib/http";
import { isLocale, type Locale } from "@/lib/i18n";
import { getChatMessages } from "@/messages/chat";

export const metadata: Metadata = { title: "Film night poll", robots: { index: false } };

export default async function Poll({ params }: PageProps<"/[locale]/poll/[id]">) {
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

async function Body({ params }: { params: PageProps<"/[locale]/poll/[id]">["params"] }) {
  const { locale, id } = await params;
  if (!isLocale(locale) || !/^[a-f0-9]{12}$/.test(id)) notFound();
  const [t, poll] = await Promise.all([getChatMessages(locale), getPoll(id, await getSessionId())]);
  if (!poll) return <p className="text-fg-2 pt-16 text-center">{t.friends.notFound}</p>;
  return <PollView initial={poll} t={t} locale={locale as Locale} />;
}
