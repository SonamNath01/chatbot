import "server-only";
import { eq } from "drizzle-orm";
import { Resend } from "resend";
import { db, schema } from "@/db";
import { blindIndex } from "@/lib/fieldcrypt";
import { maskGiftCode } from "@/lib/account/codes";
import { logError } from "@/lib/http";
import { maskPhone } from "@/lib/whatsapp/inbound";
import { waConfigured } from "@/lib/whatsapp/client";
import { deliver, findWaConversation, inWindow, isSimulated } from "@/lib/whatsapp/outbound";
import { clip, type WAMessage } from "@/lib/whatsapp/payloads";
import { pushConfigured, sendPush } from "./push";
import { sendSms } from "./sms";

/** Dedupe keys may mention a number; only its keyed hash is stored. */
export const hidePhones = (key: string) => key.replace(/\+?\d{10,13}/g, (m) => blindIndex(m));
/** Gift card codes are bearer money: the outbox keeps a hash in the key and the last four in the preview. */
const GIFT_CODE = /MAXG(?:-[A-Z0-9]{4}){3}/g;

type Status = "sent" | "sink" | "failed";

export interface Outgoing {
  /** One message per key, ever: a cron can run as often as it likes. */
  key: string;
  kind: string;
  language: string;
  phone?: string | null;
  email?: string | null;
  /** Free-form messages for the 24-hour window (and the simulator). */
  wa?: WAMessage[];
  /** Approved template for outside the window. */
  template?: WAMessage;
  mail?: {
    subject: string;
    html: string;
    attachments?: { filename: string; content: string; contentId?: string }[];
  };
  sms?: string;
  push?: { title: string; body: string; url: string };
}

/** Builds a template message with body parameters and an optional URL-button suffix. */
export function template(
  name: string,
  language: string,
  params: string[],
  urlSuffix?: string,
): WAMessage {
  return {
    type: "template",
    template: {
      name,
      language: { code: language === "hi" || language === "gu" ? language : "en" },
      components: [
        {
          type: "body",
          parameters: params.map((p) => ({
            type: "text",
            text: clip(p.replace(/\s*\n\s*/g, " "), 200),
          })),
        },
        ...(urlSuffix
          ? [
              {
                type: "button" as const,
                sub_type: "url" as const,
                index: "0",
                parameters: [{ type: "text" as const, text: urlSuffix }],
              },
            ]
          : []),
      ],
    },
  };
}

async function viaWhatsApp(o: Outgoing): Promise<Status> {
  const conv = await findWaConversation(o.phone!);
  const simulated = isSimulated(conv);
  if (!simulated && !waConfigured()) return "sink";
  const msgs = inWindow(conv) || simulated ? o.wa : o.template ? [o.template] : null;
  if (!msgs?.length) return "sink";
  await deliver(o.phone!, msgs, simulated);
  return "sent";
}

async function viaEmail(o: Outgoing): Promise<Status> {
  if (!process.env.RESEND_API_KEY) return "sink";
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: process.env.EMAIL_FROM ?? "Max Cinema <tickets@maxcinema.in>",
    to: o.email!,
    subject: o.mail!.subject,
    html: o.mail!.html,
    attachments: o.mail!.attachments as never,
  });
  return error ? "failed" : "sent";
}

async function viaPush(o: Outgoing): Promise<Status | null> {
  const p = await db.query.customerProfiles.findFirst({
    where: eq(schema.customerProfiles.phoneKey, blindIndex(o.phone!)),
  });
  if (!p?.push.length) return null;
  if (!pushConfigured()) return "sink";
  const results = await Promise.all(
    p.push.map((s) => sendPush(s, o.push!).catch(() => "failed" as const)),
  );
  const gone = p.push.filter((_, i) => results[i] === "gone");
  if (gone.length)
    await db
      .update(schema.customerProfiles)
      .set({ push: p.push.filter((s) => !gone.includes(s)) })
      .where(eq(schema.customerProfiles.phoneKey, blindIndex(o.phone!)));
  return results.includes("sent") ? "sent" : "failed";
}

/**
 * Sends one notification on every channel it has. Channels without a provider land in the outbox
 * (`notifications`, status "sink") and the console, so nothing real is sent in development.
 * SMS goes out only with a provider and a DLT template for the kind (see sms.ts).
 */
export async function notify(o: Outgoing) {
  const preview = o.sms ?? o.push?.body ?? o.mail?.subject ?? o.kind;
  const to = o.phone ? maskPhone(o.phone) : o.email ? `${o.email.slice(0, 2)}•••` : "—";
  const [row] = await db
    .insert(schema.notifications)
    .values({
      key: hidePhones(o.key).replace(GIFT_CODE, (m) => blindIndex(m)),
      kind: o.kind,
      to,
      language: o.language,
      channels: {},
      preview: preview.replace(GIFT_CODE, maskGiftCode).slice(0, 500),
    })
    .onConflictDoNothing({ target: schema.notifications.key })
    .returning({ id: schema.notifications.id });
  if (!row) return null;

  const channels: Record<string, Status> = {};
  const attempt = async (name: string, run: () => Promise<Status | null>) => {
    try {
      const s = await run();
      if (s) channels[name] = s;
    } catch (e) {
      channels[name] = "failed";
      void logError("notify", e, `${o.kind} ${name}`);
    }
  };
  await Promise.all([
    o.phone && (o.wa || o.template) ? attempt("whatsapp", () => viaWhatsApp(o)) : null,
    o.email && o.mail ? attempt("email", () => viaEmail(o)) : null,
    o.phone && o.sms ? attempt("sms", () => sendSms(o.phone!, o.sms!, o.kind)) : null,
    o.phone && o.push ? attempt("push", () => viaPush(o)) : null,
  ]);
  await db
    .update(schema.notifications)
    .set({ channels })
    .where(eq(schema.notifications.id, row.id));
  if (Object.values(channels).includes("sink"))
    console.info(`[notify sink] ${o.kind} → ${to} ${JSON.stringify(channels)}`);
  return channels;
}
