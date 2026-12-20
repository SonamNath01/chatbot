import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComplaintForm } from "@/components/care/complaint-form";
import { cinemas } from "@/components/site/data";
import { Container, Page, PageHead } from "@/components/site/page";
import { isLocale } from "@/lib/i18n";
import { getCareMessages } from "@/messages/care";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/safety">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getCareMessages(locale);
  return { title: t.safety.title, robots: { index: false } };
}

export default async function SafetyPage({ params }: PageProps<"/[locale]/safety">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, list] = await Promise.all([getCareMessages(locale), cinemas()]);
  return (
    <Page>
      <Container className="max-w-[1100px]">
        <PageHead title={t.safety.title} lead={t.safety.lead} />
        <p className="bg-coral/12 text-coral mt-6 inline-flex rounded-full px-4 py-2 text-[14.5px] font-[600]">
          {t.safety.emergency}
        </p>
        <div className="bg-bg-1 rim mt-8 rounded-[22px] p-[clamp(20px,2.6vw,40px)]">
          <ComplaintForm
            safety
            t={t}
            locale={locale}
            cinemas={list.map((c) => ({ id: c.id, name: c.name }))}
          />
        </div>
      </Container>
    </Page>
  );
}
