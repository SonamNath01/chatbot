import type { Metadata } from "next";
import { Suspense } from "react";
import { Inbox } from "@/components/admin/inbox";
import { Denied, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { DEFAULT_CANNED } from "@/lib/admin/canned";
import { listInbox } from "@/lib/bot/handoff";
import { getAgentLanguages, getSetting } from "@/lib/settings";

export const metadata: Metadata = { title: "Inbox" };

export default function InboxPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[70dvh] w-full" />}>
      <InboxContent />
    </Suspense>
  );
}

async function InboxContent() {
  const { staff, allowed } = await pageStaffWith("inbox");
  if (!allowed) return <Denied what="the inbox" />;
  const [initial, canned, languages] = await Promise.all([
    listInbox({ status: "open" }),
    getSetting("canned_replies", DEFAULT_CANNED),
    getAgentLanguages(),
  ]);
  return (
    <Inbox
      me={{ userId: staff.userId, name: staff.name }}
      initial={initial}
      canned={canned}
      languages={languages}
    />
  );
}
