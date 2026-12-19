import { Suspense } from "react";
import { ChatLoader } from "@/components/chat/loader";
import { isLocale } from "@/lib/i18n";
import { getChatMessages } from "@/messages/chat";

export default function EmbedChat({ searchParams }: PageProps<"/embed/chat">) {
  return (
    <Suspense>
      <Embed searchParams={searchParams} />
    </Suspense>
  );
}

async function Embed({ searchParams }: { searchParams: PageProps<"/embed/chat">["searchParams"] }) {
  const { lang } = await searchParams;
  const locale = typeof lang === "string" && isLocale(lang) ? lang : "en";
  return <ChatLoader locale={locale} t={await getChatMessages(locale)} embed />;
}
