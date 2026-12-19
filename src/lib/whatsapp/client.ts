import "server-only";
import type { WABody } from "./payloads";

const TIMEOUT_MS = 10_000;
const graphBase = () =>
  `https://graph.facebook.com/${process.env.WHATSAPP_GRAPH_VERSION || "v23.0"}`;

export const waConfigured = () =>
  !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

export class WhatsAppError extends Error {
  constructor(
    public status: number,
    public code: number | null,
    message: string,
  ) {
    super(message);
  }
}

async function graph(url: string, init: RequestInit = {}) {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) throw new WhatsAppError(0, null, "WhatsApp is not configured");
  const res = await fetch(url, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...init.headers,
    },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {
      error?: { code?: number; message?: string };
    };
    throw new WhatsAppError(
      res.status,
      err.error?.code ?? null,
      `Graph API ${res.status}: ${(err.error?.message ?? "request failed").slice(0, 200)}`,
    );
  }
  return res;
}

/** Sends one message (text, interactive, image, document or template). Returns the wamid. */
export async function sendMessage(body: WABody): Promise<string | null> {
  const res = await graph(`${graphBase()}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as { messages?: { id: string }[] };
  return json.messages?.[0]?.id ?? null;
}

export async function markRead(messageId: string) {
  await graph(`${graphBase()}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId }),
  });
}

/** Two hops: the media id resolves to a short-lived URL that also needs the bearer token. */
export async function downloadMedia(mediaId: string, maxBytes = 16 * 1024 * 1024) {
  const meta = (await (await graph(`${graphBase()}/${encodeURIComponent(mediaId)}`)).json()) as {
    url?: string;
    mime_type?: string;
    file_size?: number;
  };
  if (!meta.url || !meta.url.startsWith("https://"))
    throw new WhatsAppError(502, null, "Media URL missing");
  if ((meta.file_size ?? 0) > maxBytes) throw new WhatsAppError(413, null, "Media too large");
  const bytes = new Uint8Array(await (await graph(meta.url)).arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new WhatsAppError(413, null, "Media too large");
  return { bytes, mime: meta.mime_type ?? "audio/ogg" };
}
