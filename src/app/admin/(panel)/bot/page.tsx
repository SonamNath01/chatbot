import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { BotSettingsForm } from "@/components/admin/bot-settings";
import { FaqManager } from "@/components/admin/faq-manager";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { isWithinWorkingHours } from "@/lib/bot/handoff";
import { getBotSettings } from "@/lib/settings";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Bot settings & FAQ" };

export default function BotPage() {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title="Bot settings & FAQ"
        description="How the Interval Assistant says hello, when a person can take over, and the answers it quotes word for word."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[640px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="bot settings" />;
  const [settings, faqs, hours] = await Promise.all([
    getBotSettings(),
    db.select().from(schema.faqs).orderBy(asc(schema.faqs.sort), asc(schema.faqs.topic)),
    isWithinWorkingHours(),
  ]);
  const canWrite = can(staff.role, "bot.write");
  return (
    <div className="mt-8 flex flex-col gap-12">
      <BotSettingsForm settings={settings} canWrite={canWrite} openNow={hours.open} />
      <FaqManager
        faqs={faqs.map(({ updatedAt, ...f }) => ({ ...f, updatedAt: updatedAt.toISOString() }))}
        canWrite={canWrite}
      />
    </div>
  );
}
