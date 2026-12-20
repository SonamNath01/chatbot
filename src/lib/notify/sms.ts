import "server-only";

type Status = "sent" | "sink" | "failed";

export function smsProvider() {
  const e = process.env;
  if (e.SMS_PROVIDER === "msg91" && e.MSG91_AUTH_KEY && e.MSG91_SENDER_ID) return "msg91";
  if (e.SMS_PROVIDER === "twilio" && e.TWILIO_ACCOUNT_SID && e.TWILIO_AUTH_TOKEN && e.TWILIO_FROM)
    return "twilio";
  return null;
}

/** Notification kind → DLT template ID. India drops any SMS whose text doesn't match a registered template. */
function dltTemplate(kind: string): string | null {
  try {
    const map = JSON.parse(process.env.SMS_DLT_TEMPLATES || "{}") as Record<string, unknown>;
    return typeof map[kind] === "string" ? map[kind] : null;
  } catch {
    return null;
  }
}

/**
 * Backup SMS through MSG91 or Twilio. Without a provider, or for a kind with no registered DLT
 * template, it returns "sink" and nothing leaves the building.
 */
export async function sendSms(phone: string, text: string, kind: string): Promise<Status> {
  const provider = smsProvider();
  const templateId = dltTemplate(kind);
  const digits = phone.replace(/\D/g, "");
  if (!provider || !templateId || !/^91[6-9]\d{9}$/.test(digits)) return "sink";
  const e = process.env;
  const res =
    provider === "msg91"
      ? await fetch("https://api.msg91.com/api/v2/sendsms", {
          method: "POST",
          headers: { authkey: e.MSG91_AUTH_KEY!, "content-type": "application/json" },
          body: JSON.stringify({
            sender: e.MSG91_SENDER_ID,
            route: "4",
            country: "91",
            DLT_TE_ID: templateId,
            unicode: /\P{ASCII}/u.test(text) ? 1 : 0,
            sms: [{ message: text, to: [digits.slice(2)] }],
          }),
          signal: AbortSignal.timeout(10_000),
        })
      : await fetch(
          `https://api.twilio.com/2010-04-01/Accounts/${e.TWILIO_ACCOUNT_SID}/Messages.json`,
          {
            method: "POST",
            headers: {
              authorization: `Basic ${Buffer.from(`${e.TWILIO_ACCOUNT_SID}:${e.TWILIO_AUTH_TOKEN}`).toString("base64")}`,
            },
            body: new URLSearchParams({ To: `+${digits}`, From: e.TWILIO_FROM!, Body: text }),
            signal: AbortSignal.timeout(10_000),
          },
        );
  return res.ok ? "sent" : "failed";
}
