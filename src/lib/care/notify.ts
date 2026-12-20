import "server-only";
import { Resend } from "resend";
import { waConfigured } from "@/lib/whatsapp/client";
import { deliver, findWaConversation, inWindow, isSimulated } from "@/lib/whatsapp/outbound";
import { staffReplyTemplate, text } from "@/lib/whatsapp/payloads";
import type { Language } from "@/lib/types";
import { maskEmail, maskPhone } from "./rules";

export type Via = "sent" | "log" | "none" | "failed";

/** Dev sink: without a provider the message is logged (masked recipient) and reported as "log". */
function sink(channel: string, to: string, subject: string) {
  if (process.env.NODE_ENV !== "production") console.info(`[care ${channel}] ${to} · ${subject}`);
  return "log" as const;
}

export async function sendWhatsApp(
  phone: string | null | undefined,
  body: string,
  language: Language,
): Promise<Via> {
  if (!phone) return "none";
  try {
    const conv = await findWaConversation(phone);
    const simulated = isSimulated(conv);
    if (!simulated && !waConfigured())
      return sink("whatsapp", maskPhone(phone), body.split("\n")[0]);
    const msgs = inWindow(conv)
      ? text(body)
      : [staffReplyTemplate(language, "Max Cinema Care", body)];
    await deliver(phone, msgs, simulated);
    return "sent";
  } catch {
    return "failed";
  }
}

export async function sendEmail(
  email: string | null | undefined,
  subject: string,
  body: string,
): Promise<Via> {
  if (!email) return "none";
  if (!process.env.RESEND_API_KEY) return sink("email", maskEmail(email), subject);
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails
    .send({
      from: process.env.EMAIL_FROM ?? "Max Cinema <care@maxcinema.in>",
      to: email,
      subject,
      text: body,
    })
    .catch(() => ({ error: true }));
  return error ? "failed" : "sent";
}
