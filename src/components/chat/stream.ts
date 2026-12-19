import type { ChatStreamEvent } from "@/lib/types";

export class ChatHttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

/** POSTs to the chat endpoint and yields NDJSON `ChatStreamEvent`s as they arrive. */
export async function* streamChat(
  body: unknown,
  signal: AbortSignal,
  endpoint = "/api/chat",
): AsyncGenerator<ChatStreamEvent> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/x-ndjson" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    let message = "";
    let code: string | undefined;
    try {
      const j = (await res.json()) as { error?: { message?: string; code?: string } };
      message = j.error?.message ?? "";
      code = j.error?.code;
    } catch {}
    throw new ChatHttpError(res.status, message, code);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      try {
        yield JSON.parse(line) as ChatStreamEvent;
      } catch {}
    }
  }
  const tail = buf.trim();
  if (tail) {
    try {
      yield JSON.parse(tail) as ChatStreamEvent;
    } catch {}
  }
}

/**
 * Smooths bursty token delivery: text is revealed on animation frames at a rate that
 * scales with the backlog, so replies flow evenly instead of arriving in chunks.
 */
export class TokenSmoother {
  private pending = "";
  private shown = "";
  private raf = 0;
  private finished = false;
  private onDrained: (() => void) | null = null;

  constructor(
    private onText: (text: string) => void,
    private instant = false,
  ) {}

  push(text: string) {
    this.pending += text;
    if (this.instant) return this.flushAll();
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  /** Resolves when everything pushed has been shown. */
  finish(): Promise<void> {
    this.finished = true;
    if (!this.pending) return Promise.resolve();
    return new Promise((r) => (this.onDrained = r));
  }

  cancel() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private flushAll() {
    this.shown += this.pending;
    this.pending = "";
    this.onText(this.shown);
    this.onDrained?.();
  }

  private tick = () => {
    this.raf = 0;
    if (!this.pending) {
      if (this.finished) this.onDrained?.();
      return;
    }
    const n = Math.max(2, Math.ceil(this.pending.length / (this.finished ? 4 : 10)));
    let cut = Math.min(this.pending.length, n);
    const space = this.pending.indexOf(" ", cut);
    if (space > 0 && space - cut < 6) cut = space + 1;
    this.shown += this.pending.slice(0, cut);
    this.pending = this.pending.slice(cut);
    this.onText(this.shown);
    this.raf = requestAnimationFrame(this.tick);
  };
}
