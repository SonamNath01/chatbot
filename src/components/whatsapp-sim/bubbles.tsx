"use client";

import clsx from "clsx";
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
        <strong key={m.index} className="text-ink font-semibold">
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
  "flex min-h-11 w-full items-center justify-center gap-2 border-t border-rule px-3 text-[14px] font-medium text-ink transition-colors hover:bg-paper-2 active:bg-paper-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink disabled:text-ink-3";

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
        <div className="px-3 pt-2.5 pb-1 whitespace-pre-wrap">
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
          className="border-rule bg-paper-2 block w-full border-b"
          loading="lazy"
        />
        {m.image.caption && (
          <div className="px-3 pt-2 pb-1">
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
          className="border-rule hover:bg-paper-2 m-2 flex items-center gap-3 border p-3"
        >
          <span className="micro text-exit-ink">PDF</span>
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
            className="border-rule block w-full border-b"
            loading="lazy"
          />
        )}
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 px-3 pt-2.5 pb-1 text-[13px]">
          {body?.type === "body" &&
            body.parameters.map((p, i) => (
              <Fragment key={i}>
                <dt className="text-ink-3 font-mono text-[11px] leading-5">{`{{${i + 1}}}`}</dt>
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
    <Shell at={item.at}>
      <div className="px-3 pt-2.5 pb-1">
        {i.header && <p className="mb-1 font-semibold">{i.header.text}</p>}
        <div className="whitespace-pre-wrap">
          <WAText text={i.body.text} />
        </div>
        {i.footer && <p className="text-ink-3 mt-1 text-[12px]">{i.footer.text}</p>}
      </div>
      <div className="mt-1.5">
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
              <span className="micro text-ink-3 ml-1">Test</span>
            )}
          </button>
        )}
      </div>
    </Shell>
  );
}

function Shell({ at, label, children }: { at: string; label?: string; children: ReactNode }) {
  return (
    <div className="border-rule bg-paper text-ink-2 w-[86%] max-w-[300px] border text-[14.5px] leading-[1.45] shadow-[0_1px_0_rgba(17,17,16,.04)]">
      {label && <p className="micro border-rule text-ink-3 border-b px-3 py-1.5">{label}</p>}
      {children}
      <p className="text-ink-3 px-3 pb-1.5 text-right font-mono text-[10.5px] tabular-nums">
        {time(at)}
      </p>
    </div>
  );
}

export function UserBubble({ item, read }: { item: Item; read: boolean }) {
  const u = item.user!;
  return (
    <div className="bg-ink text-paper ml-auto w-fit max-w-[80%] px-3 pt-2 pb-1.5 text-[14.5px] leading-[1.45]">
      {u.via && (
        <p className="micro text-house-ink-3 mb-1 flex items-center gap-1.5">
          <ReplyGlyph /> {u.via === "list" ? "List reply" : "Button reply"}
        </p>
      )}
      <p className="break-words whitespace-pre-wrap">{u.text}</p>
      <p className="text-house-ink-3 mt-0.5 flex justify-end gap-2 font-mono text-[10.5px] tabular-nums">
        <span>{time(item.at)}</span>
        <span className={clsx("transition-colors duration-300", read ? "text-house-ink" : "")}>
          {read ? "Read" : "Sent"}
        </span>
      </p>
    </div>
  );
}
