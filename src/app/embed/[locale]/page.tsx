import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatWidget } from "@/components/chat/widget";
import { isLocale, LOCALES } from "@/lib/i18n";

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export default function EmbedPage({ params }: PageProps<"/embed/[locale]">) {
  return (
    <Suspense>
      <Embed params={params} />
    </Suspense>
  );
}

async function Embed({ params }: { params: PageProps<"/embed/[locale]">["params"] }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return <ChatWidget locale={locale} />;
}
