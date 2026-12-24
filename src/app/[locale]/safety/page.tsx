import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ComplaintForm } from "@/components/care/complaint-form";
import { cinemas } from "@/components/site/data";
import { Desk } from "@/components/site/desk";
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
    <Desk
      title={t.safety.title}
      lead={t.safety.lead}
      aside={<p className="text-coral text-[19px] leading-snug font-[660]">{t.safety.emergency}</p>}
    >
      <ComplaintForm
        safety
        t={t}
        locale={locale}
        cinemas={list.map((c) => ({ id: c.id, name: c.name }))}
      />
    </Desk>
  );
}
