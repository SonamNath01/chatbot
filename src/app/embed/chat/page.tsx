import { headers } from "next/headers";
import { Suspense } from "react";
import { ChatLoader } from "@/components/chat/loader";
import { allowedParent, embedOrigins } from "@/lib/embed";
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
  const [{ lang, host, theme }, h] = await Promise.all([searchParams, headers()]);
  const at = (process.env.VERCEL && h.get("x-forwarded-host")) || h.get("host") || "";
  const self = `${/^(localhost|127\.0\.0\.1)(:|$)/.test(at) ? "http" : "https"}://${at}`;
  const parentOrigin = allowedParent(host ?? self, self, await embedOrigins());
  if (!parentOrigin) return null;
  const locale = typeof lang === "string" && isLocale(lang) ? lang : "en";
  const forced = theme === "dark" || theme === "light" ? theme : null;
  return (
    <>
      <script>{`document.documentElement.dataset.chatTheme=${
        forced
          ? JSON.stringify(forced)
          : 'matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"'
      }`}</script>
      <ChatLoader
        locale={locale}
        t={await getChatMessages(locale)}
        embed
        parentOrigin={parentOrigin}
      />
    </>
  );
}
