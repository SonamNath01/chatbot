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
            initial={reduced ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: stagger(i), duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            <button
              type="button"
              className="c-chip"
              data-here={r.value === "/page" || r.value === "/hold" ? "" : undefined}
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
