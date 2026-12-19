import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

/** Meta signs the raw body: `X-Hub-Signature-256: sha256=<hex HMAC-SHA256(app secret)>`. */
export function verifySignature(raw: string, header: string | null, secret: string | undefined) {
  if (!secret || !header?.startsWith("sha256=")) return false;
  const got = Buffer.from(header.slice(7), "hex");
  const want = createHmac("sha256", secret).update(raw, "utf8").digest();
  return got.length === want.length && timingSafeEqual(got, want);
}

export const signBody = (raw: string, secret: string) =>
  `sha256=${createHmac("sha256", secret).update(raw, "utf8").digest("hex")}`;

const Message = z.object({
  from: z.string().regex(/^\d{6,15}$/),
  id: z.string().min(1).max(200),
  timestamp: z.string().optional(),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  interactive: z
    .object({
      type: z.string(),
      list_reply: z.object({ id: z.string(), title: z.string() }).optional(),
      button_reply: z.object({ id: z.string(), title: z.string() }).optional(),
    })
    .optional(),
  button: z.object({ payload: z.string().optional(), text: z.string() }).optional(),
  audio: z.object({ id: z.string(), mime_type: z.string().optional() }).optional(),
});

export const WebhookBody = z.object({
  object: z.string().optional(),
  entry: z
    .array(
      z.object({
        changes: z
          .array(
            z.object({
              field: z.string().optional(),
              value: z
                .object({
                  contacts: z
                    .array(
                      z.object({
                        wa_id: z.string(),
                        profile: z.object({ name: z.string() }).partial().optional(),
                      }),
                    )
                    .optional(),
                  messages: z.array(z.unknown()).optional(),
                })
                .partial(),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});
export type WebhookBody = z.infer<typeof WebhookBody>;

export type Inbound = { id: string; from: string; name?: string; at: Date } & (
  | { kind: "text"; text: string }
  | { kind: "reply"; replyId: string; title: string }
  | { kind: "audio"; mediaId: string; mime: string }
  | { kind: "unsupported"; type: string }
);

/** Every user message in a webhook delivery; statuses and malformed entries are skipped. */
export function extractMessages(body: unknown): Inbound[] {
  const parsed = WebhookBody.safeParse(body);
  if (!parsed.success) return [];
  const out: Inbound[] = [];
  for (const e of parsed.data.entry)
    for (const c of e.changes) {
      const names = new Map((c.value.contacts ?? []).map((k) => [k.wa_id, k.profile?.name]));
      for (const raw of c.value.messages ?? []) {
        const m = Message.safeParse(raw);
        if (!m.success) continue;
        const d = m.data;
        const base = {
          id: d.id,
          from: d.from,
          name: names.get(d.from) ?? undefined,
          at: d.timestamp ? new Date(Number(d.timestamp) * 1000) : new Date(),
        };
        const reply = d.interactive?.list_reply ?? d.interactive?.button_reply;
        if (d.type === "text" && d.text)
          out.push({ ...base, kind: "text", text: d.text.body.slice(0, 2000) });
        else if (d.type === "interactive" && reply)
          out.push({ ...base, kind: "reply", replyId: reply.id, title: reply.title });
        else if (d.type === "button" && d.button)
          out.push({
            ...base,
            kind: "reply",
            replyId: d.button.payload ?? `t:${d.button.text}`,
            title: d.button.text,
          });
        else if (d.type === "audio" && d.audio)
          out.push({
            ...base,
            kind: "audio",
            mediaId: d.audio.id,
            mime: d.audio.mime_type ?? "audio/ogg",
          });
        else out.push({ ...base, kind: "unsupported", type: d.type });
      }
    }
  return out;
}

/** "919876543210" → "+91 98•••••210" for logs and the admin UI. */
export const maskPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.length < 6 ? "•••" : `+${d.slice(0, 2)} ${d.slice(2, 4)}•••••${d.slice(-3)}`;
};
