import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Replay } from "@/components/admin/replay";
import { BtnLink, Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { getReplay } from "@/lib/admin/conversations";
import { pageStaffWith } from "@/lib/admin/guard";
import { audit } from "@/lib/staff";

export const metadata: Metadata = { title: "Conversation replay" };

export default function ReplayPage(props: PageProps<"/admin/conversations/[id]">) {
  return (
    <>
      <PageHeader
        eyebrow="Conversations"
        title="Replay"
        description="Step through the chat one message at a time, with every tool Maxi called and how long it took."
        actions={<BtnLink href="/admin/conversations">All conversations</BtnLink>}
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[560px]" />}>
        <Content params={props.params} />
      </Suspense>
    </>
  );
}

async function Content({ params }: { params: PageProps<"/admin/conversations/[id]">["params"] }) {
  const { staff, allowed } = await pageStaffWith("conversations.read");
  if (!allowed) return <Denied what="conversations" />;
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const replay = await getReplay(id);
  if (!replay) notFound();
  await audit(staff, "conversation.view", "conversation", id);
  return <Replay data={replay} />;
}
