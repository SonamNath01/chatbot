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
    <div className="c-suggest">
      {prompt ? <p role="status">{prompt}</p> : null}
      <ul aria-label="Suggestions">
        {replies.map((r, i) => (
          <motion.li
            key={`${r.label}-${i}`}
            initial={reduced ? false : { opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: stagger(i), duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            <button
              type="button"
              className="c-chip"
              data-here={r.value === "/page" ? "" : undefined}
              disabled={chat.busy}
              onClick={() => chat.send({ message: r.value, display: r.label })}
            >
              {r.label}
            </button>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}
