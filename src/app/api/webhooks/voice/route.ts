import { appUrl } from "@/lib/whatsapp/outbound";
import { HttpError, rateLimit, route } from "@/lib/http";
import { notify } from "@/lib/notify/send";
import { text } from "@/lib/whatsapp/payloads";
import { CLOSED, SENT, dial, menu, speak, twiml, verifyTwilio } from "@/lib/voice-call";

/**
 * "Call Maxi" phone line (Twilio Voice webhook). A short three-language menu: 1 sends a booking
 * link on WhatsApp (SMS as backup), 2 rings the box office. Full spoken booking needs a telephony
 * speech provider; this is the part that works today. Unsigned requests are refused.
 */
export const POST = route(async (req: Request) => {
  await rateLimit("voice-call", 120, 60);
  const raw = await req.text();
  if (raw.length > 10_000) throw new HttpError(413, "TOO_LARGE", "Payload too large.");
  const params = Object.fromEntries(new URLSearchParams(raw));
  const self = `${appUrl()}/api/webhooks/voice`;
  const url = self + new URL(req.url).search;
  if (
    !verifyTwilio(url, params, req.headers.get("x-twilio-signature"), process.env.TWILIO_AUTH_TOKEN)
  )
    throw new HttpError(401, "BAD_SIGNATURE", "Signature check failed.");

  const from = (params.From ?? "").replace(/[^\d+]/g, "");
  if (params.Digits === "1" && /^\+91[6-9]\d{9}$/.test(from)) {
    const link = `${appUrl()}/en/book`;
    const body = `Maxi from Max Cinema here. Book in a minute: ${link}`;
    await notify({
      key: `voice-link:${params.CallSid ?? from}`,
      kind: "voice_link",
      language: "en",
      phone: from,
      wa: text(body),
      sms: body,
    });
    return twiml(speak(SENT));
  }
  if (params.Digits === "2") {
    const office = process.env.BOX_OFFICE_PHONE?.replace(/[^\d+]/g, "");
    return twiml(office ? dial(office) : speak(CLOSED));
  }
  return twiml(menu(self));
});
