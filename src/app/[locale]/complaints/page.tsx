import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ComplaintForm } from "@/components/care/complaint-form";
import { NextSteps } from "@/components/care/next-steps";
import { OfficerBlock } from "@/components/care/officer";
import { cinemas } from "@/components/site/data";
import { Desk } from "@/components/site/desk";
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
    <Desk
      title={t.complain.title}
      lead={t.complain.lead}
      aside={
        <div className="flex flex-col gap-10">
          <NextSteps t={t} />
          <Suspense fallback={<Skeleton className="h-72 w-full rounded-[5px]" />}>
            <OfficerBlock t={t} />
          </Suspense>
        </div>
      }
    >
      <ComplaintForm
        t={t}
        locale={locale}
        cinemas={list.map((c) => ({ id: c.id, name: c.name }))}
      />
    </Desk>
  );
}
