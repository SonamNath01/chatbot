import type { Metadata } from "next";
import { Suspense } from "react";
import { Inbox } from "@/components/admin/inbox";
import { Denied, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { listInbox } from "@/lib/bot/handoff";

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
  return (
    <Inbox
      me={{ userId: staff.userId, name: staff.name }}
      initial={await listInbox({ status: "open" })}
    />
  );
}
