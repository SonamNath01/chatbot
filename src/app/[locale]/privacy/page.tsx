import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrivacyCentre } from "@/components/care/privacy-centre";
import { OfficerBlock } from "@/components/care/officer";
import { Container, Page, PageHead } from "@/components/site/page";
import { Skeleton } from "@/components/ui/skeleton";
import { isLocale } from "@/lib/i18n";
import { getCareMessages } from "@/messages/care";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/privacy">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getCareMessages(locale);
  return { title: t.privacy.title, robots: { index: false } };
}

export default async function PrivacyPage({ params }: PageProps<"/[locale]/privacy">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getCareMessages(locale);
  return (
    <Page>
      <Container>
        <PageHead title={t.privacy.title} lead={t.privacy.lead} />
        <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)] lg:gap-16">
          <PrivacyCentre t={t} locale={locale} />
          <div className="lg:sticky lg:top-24 lg:self-start">
            <Suspense fallback={<Skeleton className="h-72 w-full rounded-[18px]" />}>
              <OfficerBlock t={t} privacy />
            </Suspense>
          </div>
        </div>
      </Container>
    </Page>
  );
}
