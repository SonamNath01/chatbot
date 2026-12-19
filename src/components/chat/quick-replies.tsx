"use client";

import { motion } from "motion/react";
import { stagger } from "@/lib/motion";
import { useChatCtx } from "./context";
import type { ChatPage, QuickReply } from "./types";

export function pageReply(
  t: ReturnType<typeof useChatCtx>["t"],
  page: ChatPage,
): (QuickReply & { prompt: string }) | null {
  const kind = page.showId ? "Show" : page.filmSlug ? "Film" : page.cinemaSlug ? "Cinema" : null;
  if (!kind) return null;
  return { label: t.quick[`this${kind}`], value: "/page", prompt: t.quick[`prompt${kind}`] };
}

export function defaultReplies(t: ReturnType<typeof useChatCtx>["t"]): QuickReply[] {
  return [
    { label: t.quick.tonight, value: t.quick.tonight },
    { label: t.quick.cheapest, value: t.quick.cheapest },
    { label: t.quick.recliners, value: t.quick.recliners },
    { label: t.quick.offers, value: t.quick.offers },
    { label: t.quick.find, value: t.quick.find },
    { label: t.quick.cancel, value: t.quick.cancel },
  ];
}

export function QuickReplies({ replies, prompt }: { replies: QuickReply[]; prompt?: string }) {
  const { chat, reduced } = useChatCtx();
  if (!replies.length) return null;
  return (
    <div className="border-rule -mb-px [scrollbar-width:none] overflow-x-auto border-t px-4 py-2.5">
      {prompt ? (
        <p className="text-ink-2 mb-2 text-[13.5px]" role="status">
          {prompt}
        </p>
      ) : null}
      <ul className="flex gap-2" aria-label="Suggestions">
        {replies.map((r, i) => (
          <motion.li
            key={`${r.label}-${i}`}
            initial={reduced ? false : { opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: stagger(i), duration: 0.24 }}
          >
            <button
              type="button"
              disabled={chat.busy}
              onClick={() => chat.send({ message: r.value, display: r.label })}
              className="border-rule-strong text-ink hover:border-ink hover:bg-paper-2 h-8 shrink-0 rounded-xs border px-3 text-[13px] whitespace-nowrap transition-colors disabled:opacity-45"
            >
              {r.label}
            </button>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
