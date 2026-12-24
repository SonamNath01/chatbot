import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MyDataView } from "@/components/care/my-data";
import { OfficerBlock } from "@/components/care/officer";
import { Desk } from "@/components/site/desk";
import { Skeleton } from "@/components/ui/skeleton";
import { isLocale } from "@/lib/i18n";
import { getCareMessages } from "@/messages/care";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/my-data">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getCareMessages(locale);
  return { title: t.myData.title, robots: { index: false } };
}

export default async function MyDataPage({ params }: PageProps<"/[locale]/my-data">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getCareMessages(locale);
  return (
    <Desk
      title={t.myData.title}
      lead={t.myData.lead}
      aside={
        <Suspense fallback={<Skeleton className="h-72 w-full rounded-[5px]" />}>
          <OfficerBlock t={t} privacy />
        </Suspense>
      }
    >
      <MyDataView t={t} locale={locale} />
    </Desk>
  );
}
