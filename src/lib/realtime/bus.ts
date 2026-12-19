import "server-only";
import { EventEmitter } from "node:events";
import postgres from "postgres";
import { getSql } from "@/db";

/**
 * Realtime fan-out over Postgres LISTEN/NOTIFY.
 * Channels: `show:<showId>` (seat changes), `conv:<conversationId>` (chat), `inbox` (staff hand-off queue).
 * Each server instance with open SSE streams holds one direct connection LISTENing on `interval_rt`
 * and re-emits locally. NOTIFY payloads over ~8 KB stay on the publishing instance. See DEPLOY.md.
 */
const PG_CHANNEL = "interval_rt";

export type RealtimeEvent =
  | {
      type: "seats";
      showId: string;
      changes: { seatId: string; label: string; state: "available" | "held" | "booked" }[];
      by?: string;
    }
  | {
      type: "message";
      conversationId: string;
      message: {
        id: string;
        role: string;
        content: string;
        cards?: unknown[];
        staffName?: string;
        createdAt: string;
      };
    }
  | { type: "conversation"; conversationId: string; status: string; staffName?: string }
  | { type: "inbox"; conversationId: string; action: "new" | "updated" | "closed" }
  | { type: "typing"; conversationId: string; who: "staff" | "user" };

const g = globalThis as unknown as {
  __rtEmitter?: EventEmitter;
  __rtListener?: { sql: postgres.Sql; ready: Promise<unknown> };
  __rtSubscribers?: number;
};
const emitter = (g.__rtEmitter ??= new EventEmitter().setMaxListeners(0));

/** LISTEN needs a session, so it bypasses Neon's transaction-mode pooler. */
const listenUrl = () =>
  process.env.DATABASE_URL_UNPOOLED || (process.env.DATABASE_URL ?? "").replace("-pooler.", ".");

function startListener() {
  const sql = postgres(listenUrl(), { max: 1, onnotice: () => {} });
  const ready = sql
    .listen(PG_CHANNEL, (payload) => {
      try {
        const { channel, event } = JSON.parse(payload) as { channel: string; event: RealtimeEvent };
        emitter.emit(channel, event);
      } catch {}
    })
    .catch(() => {
      if (g.__rtListener?.sql === sql) g.__rtListener = undefined;
      void sql.end({ timeout: 0 });
    });
  return { sql, ready };
}

export async function publish(channel: string, event: RealtimeEvent) {
  const payload = JSON.stringify({ channel, event });
  if (process.env.REALTIME_DISABLED === "1" || payload.length > 7900) {
    emitter.emit(channel, event);
    return;
  }
  await getSql().notify(PG_CHANNEL, payload);
}

/** The direct connection is held only while this instance has SSE subscribers. */
export async function subscribe(channel: string, fn: (e: RealtimeEvent) => void) {
  emitter.on(channel, fn);
  g.__rtSubscribers = (g.__rtSubscribers ?? 0) + 1;
  let active = true;
  const unsubscribe = () => {
    if (!active) return;
    active = false;
    emitter.off(channel, fn);
    g.__rtSubscribers! -= 1;
    const listener = g.__rtListener;
    if (g.__rtSubscribers || !listener) return;
    g.__rtListener = undefined;
    void listener.sql.end({ timeout: 5 });
  };
  if (process.env.REALTIME_DISABLED !== "1") await (g.__rtListener ??= startListener()).ready;
  return unsubscribe;
}

/** Build a Server-Sent Events response that relays the given channels. */
export function sseResponse(
  channels: string[],
  signal: AbortSignal,
  init?: (send: (e: unknown) => void) => Promise<void> | void,
) {
  const enc = new TextEncoder();
  let cleanup: (() => void)[] = [];
  const stream = new ReadableStream({
    async start(controller) {
      const send = (e: unknown) => {
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
        } catch {}
      };
      controller.enqueue(enc.encode(`retry: 1500\n\n`));
      for (const ch of channels) cleanup.push(await subscribe(ch, send));
      const ping = setInterval(() => {
        try {
          controller.enqueue(enc.encode(`: ping\n\n`));
        } catch {}
      }, 15000);
      cleanup.push(() => clearInterval(ping));
      await init?.(send);
      const close = () => {
        cleanup.forEach((c) => c());
        cleanup = [];
        try {
          controller.close();
        } catch {}
      };
      if (signal.aborted) close();
      else signal.addEventListener("abort", close, { once: true });
    },
    cancel() {
      cleanup.forEach((c) => c());
      cleanup = [];
    },
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
