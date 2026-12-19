import "server-only";
import { Resend } from "resend";
import { waConfigured } from "@/lib/whatsapp/client";
import { deliver, findWaConversation, inWindow, isSimulated } from "@/lib/whatsapp/outbound";
import { text } from "@/lib/whatsapp/payloads";

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** Emails a plain chat transcript. False when email delivery isn't configured. */
export async function emailTranscript(to: string, body: string): Promise<boolean> {
  if (!process.env.RESEND_API_KEY) return false;
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: process.env.EMAIL_FROM ?? "Max Cinema <hello@maxcinema.in>",
    to,
    subject: "Your chat with Maxi, Max Cinema",
    text: body,
    html: `<pre style="font:14px/1.6 system-ui,sans-serif;white-space:pre-wrap">${esc(body)}</pre>`,
  });
  return !error;
}

/**
 * Sends the transcript on WhatsApp. Free-form text is only allowed inside the 24-hour window,
 * so this returns false for numbers that haven't messaged Max Cinema recently.
 */
export async function whatsappTranscript(phone: string, body: string): Promise<boolean> {
  const conv = await findWaConversation(phone);
  const simulated = isSimulated(conv);
  if ((!simulated && !waConfigured()) || !inWindow(conv)) return false;
  const chunks = body.match(/[\s\S]{1,3800}/g) ?? [];
  await deliver(phone, chunks.flatMap(text), simulated);
  return true;
}
