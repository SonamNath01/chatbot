import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import {
  Badge,
  Denied,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  btnClass,
  cx,
} from "@/components/admin/ui";
import { searchConversations, type ConversationQuery } from "@/lib/admin/conversations";
import { LANG_LABEL, whenShort } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";

export const metadata: Metadata = { title: "Conversations" };

const STATUS: Record<string, string> = {
  bot: "With Maxi",
  waiting_human: "Waiting",
  human: "With staff",
  closed: "Closed",
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export default function ConversationsPage(props: PageProps<"/admin/conversations">) {
  return (
    <>
      <PageHeader
        eyebrow="Box office"
        title="Conversations"
        description="Search every chat on the site and WhatsApp. Phone numbers, emails and card details are masked."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[560px]" />}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Results({
  searchParams,
}: {
  searchParams: PageProps<"/admin/conversations">["searchParams"];
}) {
  const { allowed } = await pageStaffWith("conversations.read");
  if (!allowed) return <Denied what="conversations" />;
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const f: ConversationQuery = {
    q: one("q")?.slice(0, 120),
    channel:
      one("channel") === "web" || one("channel") === "whatsapp"
        ? (one("channel") as "web")
        : undefined,
    language: one("language") && one("language")! in LANG_LABEL ? one("language") : undefined,
    status: one("status") && one("status")! in STATUS ? one("status") : undefined,
    from: DATE.test(one("from") ?? "") ? one("from") : undefined,
    to: DATE.test(one("to") ?? "") ? one("to") : undefined,
    handedOff: one("handoff") === "1",
    page: Math.min(200, Math.max(0, Number(one("page") ?? 0) || 0)),
  };
  const { rows, more, page } = await searchConversations(f);
  const filtered = !!(f.q || f.channel || f.language || f.status || f.from || f.to || f.handedOff);
  const qs = (p: number) => {
    const u = new URLSearchParams(
      Object.entries(sp).filter(([, v]) => typeof v === "string") as [string, string][],
    );
    u.set("page", String(p));
    return u.toString();
  };

  return (
    <div className="mt-8 flex flex-col gap-6">
      <Form
        action="/admin/conversations"
        role="search"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_repeat(2,minmax(150px,1fr))_auto] lg:items-end"
      >
        <label className="col-span-2 flex flex-col gap-1.5 md:col-span-3 lg:col-span-1">
          <span className="micro text-ink-2">Words in the chat</span>
          <Input
            name="q"
            defaultValue={f.q}
            placeholder="refund, parking, Rumble…"
            autoComplete="off"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Channel</span>
          <Select name="channel" defaultValue={f.channel ?? ""}>
            <option value="">Both</option>
            <option value="web">Website</option>
            <option value="whatsapp">WhatsApp</option>
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Language</span>
          <Select name="language" defaultValue={f.language ?? ""}>
            <option value="">Any</option>
            {Object.entries(LANG_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Status</span>
          <Select name="status" defaultValue={f.status ?? ""}>
            <option value="">Any</option>
            {Object.entries(STATUS).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">From</span>
          <Input type="date" name="from" defaultValue={f.from} className="font-mono" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">To</span>
          <Input type="date" name="to" defaultValue={f.to} className="font-mono" />
        </label>
        <div className="col-span-2 flex items-center gap-3 md:col-span-3 lg:col-span-1">
          <label className="flex min-h-10 items-center gap-2 text-[14px] whitespace-nowrap">
            <input
              type="checkbox"
              name="handoff"
              value="1"
              defaultChecked={f.handedOff}
              className="accent-ink size-4"
            />
            Hand-offs
          </label>
          <button type="submit" className={cx(btnClass("primary"), "flex-1 lg:flex-none")}>
            Search
          </button>
          {filtered && (
            <Link href="/admin/conversations" className={btnClass("ghost")}>
              Clear
            </Link>
          )}
        </div>
      </Form>

      <section className="border-rule border" aria-label="Results">
        {rows.length === 0 ? (
          <EmptyState
            art="inbox"
            title={filtered ? "No chat matches that." : "No conversations yet."}
            body={
              filtered
                ? "Try fewer words or a wider date range."
                : "Chats from the site and WhatsApp appear here."
            }
          />
        ) : (
          <ul className="divide-rule divide-y">
            {rows.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/admin/conversations/${r.id}`}
                  className="hover:bg-paper-2 active:bg-paper-3 focus-visible:bg-paper-2 grid gap-1.5 px-4 py-3.5 transition-colors md:grid-cols-[150px_minmax(0,1fr)_auto] md:items-center md:gap-6"
                >
                  <span className="text-ink-3 font-mono text-[12.5px] tabular-nums">
                    {whenShort(r.createdAt)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[15px]">{r.first ?? "No message"}</span>
                    {r.hit && r.hit !== r.first && (
                      <span className="text-ink-2 mt-0.5 block truncate text-[13px]">{r.hit}</span>
                    )}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Badge>{r.channel === "whatsapp" ? "WhatsApp" : "Website"}</Badge>
                    <Badge>{LANG_LABEL[r.language] ?? r.language}</Badge>
                    {r.handedOff && <Badge tone="caution">Hand-off</Badge>}
                    {r.booked && <Badge tone="go">Booked</Badge>}
                    <span className="text-ink-3 font-mono text-[12px] tabular-nums">
                      {r.messages} msgs
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {(page > 0 || more) && (
        <nav aria-label="Pages" className="flex justify-between">
          {page > 0 ? (
            <Link
              href={`/admin/conversations?${qs(page - 1)}`}
              className={btnClass("outline", "sm")}
            >
              Newer
            </Link>
          ) : (
            <span />
          )}
          {more && (
            <Link
              href={`/admin/conversations?${qs(page + 1)}`}
              className={btnClass("outline", "sm")}
            >
              Older
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
