import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Tracker } from "@/components/care/tracker";
import { Desk } from "@/components/site/desk";
import { Skeleton } from "@/components/ui/skeleton";
import { isLocale } from "@/lib/i18n";
import { getCareMessages } from "@/messages/care";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/track">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getCareMessages(locale);
  return { title: t.track.title, robots: { index: false } };
}

export default async function TrackPage({ params }: PageProps<"/[locale]/track">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getCareMessages(locale);
  return (
    <Desk title={t.track.title} lead={t.track.lead}>
      <Suspense fallback={<Skeleton className="h-56 w-full rounded-[5px]" />}>
        <Tracker t={t} locale={locale} />
      </Suspense>
    </Desk>
  );
}
