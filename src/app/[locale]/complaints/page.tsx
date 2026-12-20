import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ComplaintForm } from "@/components/care/complaint-form";
import { NextSteps } from "@/components/care/next-steps";
import { OfficerBlock } from "@/components/care/officer";
import { cinemas } from "@/components/site/data";
import { Container, Page, PageHead } from "@/components/site/page";
import { Skeleton } from "@/components/ui/skeleton";
import { isLocale } from "@/lib/i18n";
import { getCareMessages } from "@/messages/care";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/complaints">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getCareMessages(locale);
  return { title: t.footer.complaints, description: t.complain.lead };
}

export default async function ComplaintsPage({ params }: PageProps<"/[locale]/complaints">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, list] = await Promise.all([getCareMessages(locale), cinemas()]);
  return (
    <Page>
      <Container>
        <PageHead title={t.complain.title} lead={t.complain.lead} />
        <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(280px,380px)] lg:gap-16">
          <div className="bg-bg-1 rim rounded-[22px] p-[clamp(20px,2.6vw,40px)]">
            <ComplaintForm
              t={t}
              locale={locale}
              cinemas={list.map((c) => ({ id: c.id, name: c.name }))}
            />
          </div>
          <div className="flex flex-col gap-10 lg:sticky lg:top-24 lg:self-start">
            <NextSteps t={t} />
            <Suspense fallback={<Skeleton className="h-72 w-full rounded-[18px]" />}>
              <OfficerBlock t={t} />
            </Suspense>
          </div>
        </div>
      </Container>
    </Page>
  );
}
