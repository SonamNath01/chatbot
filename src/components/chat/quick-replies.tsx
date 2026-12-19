"use client";

import { motion } from "motion/react";
import { stagger } from "@/lib/motion";
import { useChatCtx } from "./context";
import type { ChatPage, QuickReply } from "./types";

export function defaultReplies(t: ReturnType<typeof useChatCtx>["t"], page: ChatPage): QuickReply[] {
  const base: QuickReply[] = [
    { label: t.quick.tonight, value: t.quick.tonight },
    { label: t.quick.cheapest, value: t.quick.cheapest },
    { label: t.quick.recliners, value: t.quick.recliners },
    { label: t.quick.offers, value: t.quick.offers },
    { label: t.quick.find, value: t.quick.find },
    { label: t.quick.cancel, value: t.quick.cancel },
  ];
  return base.slice(0, page.showId || page.filmSlug ? 4 : 6);
}

export function QuickReplies({ replies }: { replies: QuickReply[] }) {
  const { chat, reduced } = useChatCtx();
  if (!replies.length) return null;
  return (
    <div className="-mb-px overflow-x-auto border-t border-rule px-4 py-2.5 [scrollbar-width:none]">
      <ul className="flex gap-2" aria-label="Suggestions">
        {replies.map((r, i) => (
          <motion.li key={`${r.label}-${i}`} initial={reduced ? false : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: stagger(i), duration: 0.24 }}>
            <button
              type="button"
              disabled={chat.busy}
              onClick={() => chat.send({ message: r.value, display: r.label })}
              className="h-8 shrink-0 rounded-xs border border-rule-strong px-3 text-[13px] whitespace-nowrap text-ink transition-colors hover:border-ink hover:bg-paper-2 disabled:opacity-45"
            >
              {r.label}
            </button>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
