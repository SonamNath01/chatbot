import "server-only";
import { EventEmitter } from "node:events";
import { getSql } from "@/db";

/**
 * Realtime fan-out over Postgres LISTEN/NOTIFY.
 * Channels: `show:<showId>` (seat changes), `conv:<conversationId>` (chat), `inbox` (staff hand-off queue).
 * Every server instance LISTENs once on `interval_rt` and re-emits locally; SSE routes subscribe locally.
 */
const PG_CHANNEL = "interval_rt";

export type RealtimeEvent =
  | { type: "seats"; showId: string; changes: { seatId: string; label: string; state: "available" | "held" | "booked" }[]; by?: string }
  | { type: "message"; conversationId: string; message: { id: string; role: string; content: string; cards?: unknown[]; staffName?: string; createdAt: string } }
  | { type: "conversation"; conversationId: string; status: string; staffName?: string }
  | { type: "inbox"; conversationId: string; action: "new" | "updated" | "closed" }
  | { type: "typing"; conversationId: string; who: "staff" | "user" };

const g = globalThis as unknown as { __rtEmitter?: EventEmitter; __rtListening?: Promise<void> };
const emitter = (g.__rtEmitter ??= Object.assign(new EventEmitter(), {}).setMaxListeners(0));

function ensureListening() {
  if (process.env.REALTIME_DISABLED === "1") return Promise.resolve();
  g.__rtListening ??= getSql()
    .listen(PG_CHANNEL, (payload) => {
      try {
        const { channel, event } = JSON.parse(payload) as { channel: string; event: RealtimeEvent };
        emitter.emit(channel, event);
      } catch {}
    })
    .then(() => undefined)
    .catch(() => {
      g.__rtListening = undefined;
    });
  return g.__rtListening;
}

export async function publish(channel: string, event: RealtimeEvent) {
  const payload = JSON.stringify({ channel, event });
  if (process.env.REALTIME_DISABLED === "1" || payload.length > 7900) {
    emitter.emit(channel, event);
    return;
  }
  await getSql().notify(PG_CHANNEL, payload);
}

export async function subscribe(channel: string, fn: (e: RealtimeEvent) => void) {
  await ensureListening();
  emitter.on(channel, fn);
  return () => {
    emitter.off(channel, fn);
  };
}

/** Build a Server-Sent Events response that relays the given channels. */
export function sseResponse(channels: string[], signal: AbortSignal, init?: (send: (e: unknown) => void) => Promise<void> | void) {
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
      signal.addEventListener("abort", () => {
        cleanup.forEach((c) => c());
        cleanup = [];
        try {
          controller.close();
        } catch {}
      });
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
