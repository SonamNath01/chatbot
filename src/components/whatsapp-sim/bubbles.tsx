"use client";

import { Fragment, type ReactNode } from "react";
import type { WABody, WAInteractive } from "@/lib/whatsapp/payloads";

export interface Item {
  id: string;
  at: string;
  dir: "in" | "out";
  raw: unknown;
  user?: { text: string; via?: "list" | "button"; wamid: string };
  bot?: WABody;
}

export const isTestPay = (url: string) => url.includes("/pay/test/");
const time = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });

/** WhatsApp formatting (*bold*, _italic_, `mono`, ```block```), rendered as React nodes. */
export function WAText({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <Fragment key={i}>
          {i ? <br /> : null}
          {inline(line)}
        </Fragment>
      ))}
    </>
  );
}

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /```([^`]+)```|\*([^*\n]+)\*|_([^_\n]+)_|`([^`\n]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    if (m[2])
      out.push(
        <strong key={m.index} className="font-semibold">
          {m[2]}
        </strong>,
      );
    else if (m[3]) out.push(<em key={m.index}>{m[3]}</em>);
    else
      out.push(
        <code key={m.index} className="font-mono text-[0.9em] tracking-tight">
          {m[1] ?? m[4]}
        </code>,
      );
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

const ListGlyph = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    aria-hidden
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
  >
    <path d="M5.5 4h8M5.5 8h8M5.5 12h8" />
    <circle cx="2.5" cy="4" r=".9" fill="currentColor" stroke="none" />
    <circle cx="2.5" cy="8" r=".9" fill="currentColor" stroke="none" />
    <circle cx="2.5" cy="12" r=".9" fill="currentColor" stroke="none" />
  </svg>
);
const ReplyGlyph = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    aria-hidden
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
  >
    <path d="M6 4 2.5 7.5 6 11M3 7.5h6.5a4 4 0 0 1 4 4V13" />
  </svg>
);
const OutGlyph = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    aria-hidden
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
  >
    <path d="M5 11 11 5M6.5 5H11v4.5" />
  </svg>
);

const actionBtn =
  "flex min-h-11 w-full items-center justify-center gap-2 border-t border-[#e9edef] px-3 text-[15px] font-medium text-[#027a62] hover:bg-[#f5f6f6] active:bg-[#e9edef] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#111b21] disabled:text-[#667781]";

const Ticks = ({ read }: { read: boolean }) => (
  <svg
    width="17"
    height="11"
    viewBox="0 0 17 11"
    aria-hidden
    fill="none"
    stroke={read ? "#0a8fc7" : "#667781"}
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="transition-[stroke] duration-300"
  >
    <path d="m1 6 3 3 6.5-7.5M7.5 8.5l.6.5L15 1.5" />
  </svg>
);

const Tail = ({ out }: { out?: boolean }) => (
  <svg
    width="8"
    height="13"
    viewBox="0 0 8 13"
    aria-hidden
    fill="currentColor"
    className={out ? "absolute top-0 -right-2 text-[#d9fdd3]" : "absolute top-0 -left-2 text-white"}
  >
    <path
      d={
        out
          ? "M0 0h6.500c1.300 0 2 1.500 1.200 2.500L0 11.500Z"
          : "M8 0H1.500C.2 0-.5 1.500.300 2.500L8 11.500Z"
      }
    />
  </svg>
);

export interface BubbleHandlers {
  onReply: (id: string, title: string, via: "list" | "button") => void;
  onList: (item: Item, i: Extract<WAInteractive, { type: "list" }>) => void;
  onUrl: (url: string, label: string) => void;
  busy: boolean;
}

export function BotBubble({ item, h }: { item: Item; h: BubbleHandlers }) {
  const m = item.bot!;
  if (m.type === "text")
    return (
      <Shell at={item.at}>
        <div className="px-2.5 pt-2 whitespace-pre-wrap">
          <WAText text={m.text.body} />
        </div>
      </Shell>
    );
  if (m.type === "image")
    return (
      <Shell at={item.at}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={m.image.link}
          alt={
            m.image.caption
              ? `Image: ${m.image.caption.split("\n")[0].replace(/\*/g, "")}`
              : "Image"
          }
          className="block w-full rounded-lg rounded-tl-none border-4 border-b-0 border-white bg-[#e9edef]"
          loading="lazy"
        />
        {m.image.caption && (
          <div className="px-2.5 pt-1.5">
            <WAText text={m.image.caption} />
          </div>
        )}
      </Shell>
    );
  if (m.type === "document")
    return (
      <Shell at={item.at}>
        <a
          href={m.document.link}
          target="_blank"
          rel="noreferrer"
          className="m-1 flex min-h-14 items-center gap-3 rounded-md bg-[#f5f6f6] p-3 hover:bg-[#e9edef]"
        >
          <span className="rounded-[3px] bg-[#c4302b] px-1.5 py-1 text-[11px] font-bold text-white">
            PDF
          </span>
          <span className="truncate text-[14px]">{m.document.filename ?? "Document"}</span>
        </a>
      </Shell>
    );
  if (m.type === "template") {
    const t = m.template;
    const header = t.components?.find((c) => c.type === "header");
    const img =
      header?.type === "header" ? header.parameters.find((p) => p.type === "image") : undefined;
    const body = t.components?.find((c) => c.type === "body");
    const btn = t.components?.find((c) => c.type === "button");
    return (
      <Shell at={item.at} label={`Template · ${t.name} · ${t.language.code}`}>
        {img?.type === "image" && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img.image.link}
            alt="Template header image"
            className="block w-full rounded-lg border-4 border-b-0 border-white"
            loading="lazy"
          />
        )}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-2.5 pt-2 text-[13.5px]">
          {body?.type === "body" &&
            body.parameters.map((p, i) => (
              <Fragment key={i}>
                <dt className="font-mono text-[11.5px] leading-5 text-[#54656f]">{`{{${i + 1}}}`}</dt>
                <dd className="min-w-0 break-words">{p.text}</dd>
              </Fragment>
            ))}
        </dl>
        {btn?.type === "button" && (
          <button type="button" className={actionBtn} disabled>
            <OutGlyph /> URL button
          </button>
        )}
      </Shell>
    );
  }
  const i = m.interactive;
  return (
    <Shell
      at={item.at}
      after={
        <>
          {i.type === "list" && (
            <button
              type="button"
              className={actionBtn}
              onClick={() => h.onList(item, i)}
              aria-haspopup="dialog"
            >
              <ListGlyph /> {i.action.button}
            </button>
          )}
          {i.type === "button" &&
            i.action.buttons.map((b) => (
              <button
                key={b.reply.id}
                type="button"
                className={actionBtn}
                disabled={h.busy}
                onClick={() => h.onReply(b.reply.id, b.reply.title, "button")}
              >
                <ReplyGlyph /> {b.reply.title}
              </button>
            ))}
          {i.type === "cta_url" && (
            <button
              type="button"
              className={actionBtn}
              onClick={() => h.onUrl(i.action.parameters.url, i.action.parameters.display_text)}
            >
              <OutGlyph /> {i.action.parameters.display_text}
              {isTestPay(i.action.parameters.url) && (
                <span className="ml-1 text-[12.5px] font-normal text-[#54656f]">Test</span>
              )}
            </button>
          )}
        </>
      }
    >
      <div className="px-2.5 pt-2">
        {i.header && <p className="mb-1 font-semibold">{i.header.text}</p>}
        <div className="whitespace-pre-wrap">
          <WAText text={i.body.text} />
        </div>
        {i.footer && <p className="mt-1 text-[12.5px] text-[#54656f]">{i.footer.text}</p>}
      </div>
    </Shell>
  );
}

function Shell({
  at,
  label,
  after,
  children,
}: {
  at: string;
  label?: string;
  after?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative w-full rounded-lg rounded-tl-none bg-white text-[14.5px] leading-[1.4] text-[#111b21] shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]">
      <Tail />
      {label && (
        <p className="border-b border-[#e9edef] px-3 py-1.5 text-[12.5px] text-[#54656f]">
          {label}
        </p>
      )}
      {children}
      <p className="px-2.5 pb-1.5 text-right text-[11.5px] text-[#54656f]">{time(at)}</p>
      {after}
    </div>
  );
}

export function UserBubble({ item, read }: { item: Item; read: boolean }) {
  const u = item.user!;
  return (
    <div className="relative ml-auto w-fit rounded-lg rounded-tr-none bg-[#d9fdd3] px-2.5 pt-1.5 pb-1 text-[14.5px] leading-[1.4] text-[#111b21] shadow-[0_1px_0.5px_rgb(11_20_26/0.13)]">
      <Tail out />
      {u.via && (
        <p className="mb-1 flex items-center gap-1.5 rounded-[5px] border-l-4 border-[#06cf9c] bg-black/5 px-2 py-1 text-[12.5px] text-[#54656f]">
          <ReplyGlyph /> {u.via === "list" ? "List reply" : "Button reply"}
        </p>
      )}
      <p className="break-words whitespace-pre-wrap">{u.text}</p>
      <p className="flex items-center justify-end gap-1 text-[11.5px] text-[#54656f]">
        {time(item.at)}
        <Ticks read={read} />
        <span className="sr-only">{read ? "Read" : "Sent"}</span>
      </p>
    </div>
  );
}
