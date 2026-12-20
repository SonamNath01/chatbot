import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { cinemas } from "@/components/site/data";
import { ReportLost, TrackLost } from "@/components/site/lost-forms";
import { Container, Page, PageHead } from "@/components/site/page";
import { Skeleton } from "@/components/ui/skeleton";
import { isLocale, type Locale } from "@/lib/i18n";
import { istDateKey } from "@/lib/time";
import { getSiteMessages, type SiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/lost-found">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.lost.title, description: t.more.lost.lead };
}

export default async function LostFoundPage({ params }: PageProps<"/[locale]/lost-found">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getSiteMessages(locale);
  const m = t.more.lost;
  return (
    <Page>
      <Container>
        <PageHead title={m.title} lead={m.lead} />
        <div className="mt-10 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <section
            aria-labelledby="report"
            className="bg-bg-1 rim rounded-[22px] p-[clamp(20px,3vw,40px)]"
          >
            <h2 id="report" className="h2 mb-5">
              {m.reportTitle}
            </h2>
            <Suspense fallback={<Skeleton className="h-96 rounded-[18px]" />}>
              <Report locale={locale} t={t} />
            </Suspense>
          </section>
          <section
            aria-labelledby="track"
            className="bg-bg-1 rim self-start rounded-[22px] p-[clamp(20px,3vw,40px)]"
          >
            <h2 id="track" className="h2 mb-5">
              {m.trackTitle}
            </h2>
            <TrackLost t={m} locale={locale} />
          </section>
        </div>
      </Container>
    </Page>
  );
}

async function Report({ locale, t }: { locale: Locale; t: SiteMessages }) {
  await connection();
  const list = await cinemas();
  return (
    <ReportLost
      cinemas={list.map((c) => ({
        id: c.id,
        name: `${c.name.replace(/^Max Cinema /, "")}, ${c.city.name[locale]}`,
      }))}
      today={istDateKey()}
      t={t.more.lost}
      copy={t.offers}
    />
  );
}
