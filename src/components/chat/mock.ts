"use client";

import { useEffect, useState } from "react";
import type { ChatCard, ChatStreamEvent } from "@/lib/types";

/**
 * Dev-only stand-in for POST /api/chat, used only while the real endpoint is missing (404) in
 * development or when NEXT_PUBLIC_CHAT_MOCK=1. Never active in production builds.
 */
let detected: boolean | null = null;

export function useMockChat() {
  const [on, setOn] = useState(() => process.env.NODE_ENV !== "production" && (process.env.NEXT_PUBLIC_CHAT_MOCK === "1" || detected === true));
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || on || detected !== null) return;
    fetch("/api/chat/config", { cache: "no-store" })
      .then((r) => {
        detected = r.status === 404;
        setOn(detected);
      })
      .catch(() => {});
  }, [on]);
  return on;
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((res, rej) => {
    const t = setTimeout(res, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      rej(new DOMException("aborted", "AbortError"));
    });
  });

const FILM = (slug: string, title: string, genres: string[], languages: string[]) => ({
  id: slug,
  slug,
  title,
  posterUrl: `/api/posters/${slug}`,
  certificate: "UA13+" as const,
  runtimeMin: 132,
  languages,
  genres,
});

export async function* mockStream(body: { message: string; conversationId: string | null; action?: { type: string; payload?: Record<string, unknown> } }, signal: AbortSignal): AsyncGenerator<ChatStreamEvent> {
  const conversationId = body.conversationId ?? `mock-${Date.now()}`;
  yield { type: "meta", conversationId, language: "en", status: "bot" };
  yield { type: "thinking" };
  await sleep(700, signal);
  const q = body.message.toLowerCase();
  const say = async function* (text: string) {
    for (const w of text.match(/\S+\s*/g) ?? []) {
      yield { type: "token", text: w } as ChatStreamEvent;
      await sleep(30 + Math.random() * 50, signal);
    }
  };
  if (q.includes("offer")) {
    yield* say("Here's what's running this week. Tap one to use it at checkout.");
    const card: ChatCard = {
      kind: "offers",
      offers: [
        { code: "TUESDAY99", title: "₹99 Tuesdays", description: "Classic seats at ₹99 for every Tuesday show.", kind: "weekday" },
        { code: "COMBO249", title: "Interval Combo at ₹249", description: "Pre-order the combo and pay ₹249 instead of ₹420.", kind: "combo" },
        { code: "RECLINE2", title: "Wednesday recliners: buy 1, get 1", description: "Every second recliner is free on Wednesday shows.", kind: "weekday" },
      ],
    };
    yield { type: "card", card };
  } else {
    yield* say("Tonight's picks near you. *Lohe Ka Shehar* is filling fast in Vistara, and *Kesudo* has recliners left.");
    yield {
      type: "card",
      card: {
        kind: "films",
        films: [
          FILM("lohe-ka-shehar", "Lohe Ka Shehar", ["Action", "Thriller"], ["Hindi", "Gujarati"]),
          FILM("kesudo", "Kesudo", ["Drama", "Family"], ["Gujarati"]),
          FILM("the-salt-line", "The Salt Line", ["Thriller", "Mystery"], ["English", "Hindi"]),
        ],
      },
    };
  }
  yield { type: "quick_replies", replies: [{ label: "Recliners", value: "Recliners tonight" }, { label: "Cheapest show", value: "Cheapest show tonight" }, { label: "Today's offers", value: "What offers are running?" }] };
  yield { type: "done", messageId: `m-${Date.now()}`, language: "en" };
}
