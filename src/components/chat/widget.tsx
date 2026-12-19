import type { Locale } from "@/lib/i18n";
import { getChatMessages } from "@/messages/chat";
import { ChatLoader } from "./loader";

/** Floating chat launcher + panel, mounted once in the locale layout so it survives navigation. */
export async function ChatWidget({ locale }: { locale: Locale }) {
  const t = await getChatMessages(locale);
  return <ChatLoader locale={locale} t={t} />;
}
