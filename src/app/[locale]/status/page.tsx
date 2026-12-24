import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { serviceStatus } from "@/components/site/extras";
import { Desk } from "@/components/site/desk";
import { cn } from "@/components/ui/cn";
import { Skeleton } from "@/components/ui/skeleton";
import { dayMonth, time12 } from "@/lib/catalog/format";
import { worst } from "@/lib/catalog/site-rules";
import { fmt, isLocale, type Locale } from "@/lib/i18n";
import { getSiteMessages, type SiteMessages } from "@/messages/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/status">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.status.title, description: t.more.status.lead };
}

export default async function StatusPage({ params }: PageProps<"/[locale]/status">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getSiteMessages(locale);
  return (
    <Desk title={t.more.status.title} lead={t.more.status.lead}>
      <Suspense fallback={<Skeleton className="h-80 rounded-[5px]" />}>
        <Body locale={locale} t={t} />
      </Suspense>
    </Desk>
  );
}

const TONE = { ok: "bg-sage", degraded: "bg-amber", down: "bg-coral" } as const;

async function Body({ locale, t }: { locale: Locale; t: SiteMessages }) {
  await connection();
  const s = await serviceStatus();
  const m = t.more.status;
  const overall = worst(...Object.values(s.parts));
  const msg = s.incident.active ? s.incident.message[locale] || s.incident.message.en : "";
  return (
    <div className="grid gap-9">
      <div aria-live="polite">
        <p className="flex items-center gap-3 text-[clamp(26px,2.5vw,44px)] leading-tight font-[760] tracking-[-0.025em] [font-stretch:112%]">
          <span
            aria-hidden
            className={cn(
              "size-3 rounded-full",
              TONE[overall],
              overall !== "ok" && "animate-pulse",
            )}
          />
          {overall === "ok" ? m.allOk : m.someIssue}
        </p>
        <p className="text-fg-2 mt-2 text-[14.5px]">
          {fmt(m.checked, { time: time12(s.checkedAt) })}
        </p>
      </div>
      {msg && (
        <section aria-labelledby="notice">
          <h2 id="notice" className="h2">
            {m.notice}
          </h2>
          <p className="mt-2 text-[16px] leading-relaxed">{msg}</p>
          {s.incident.since && (
            <p className="text-fg-2 mt-2 text-[14.5px]">
              {fmt(m.since, {
                time: `${dayMonth(s.incident.since, locale)}, ${time12(s.incident.since)}`,
              })}
            </p>
          )}
        </section>
      )}
      <ul>
        {(["booking", "payments", "maxi"] as const).map((k) => (
          <li
            key={k}
            className="flex items-center justify-between gap-4 border-t border-[var(--color-line)] py-5"
          >
            <span className="text-[17px] font-[640]">{m.parts[k]}</span>
            <span className="text-fg-2 flex items-center gap-2.5 text-[15px]">
              <span aria-hidden className={cn("size-2.5 rounded-full", TONE[s.parts[k]])} />
              {m.states[s.parts[k]]}
            </span>
          </li>
        ))}
      </ul>
      <section aria-labelledby="how" className="text-fg-2 max-w-2xl text-[16px] leading-relaxed">
        <h2 id="how" className="text-fg text-[17px] font-[650]">
          {m.how}
        </h2>
        <p className="mt-2">{m.howBody}</p>
        <p className="mt-3">{m.ifStuck}</p>
      </section>
    </div>
  );
}
