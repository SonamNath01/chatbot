const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const PHONE = /(?:\+?91[\s-]?)?(?<!\d)[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;
const CARD = /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g;
const UPI = /\b[\w.-]{2,}@(?:ok\w+|ybl|ibl|axl|upi|paytm|apl|icici|sbi|hdfcbank|axisbank)\b/gi;
const OTP = /\b(otp|pin|cvv|code)\b(\D{0,12})(\d{3,8})\b/gi;
const AADHAAR = /(?<!\d)\d{4}[\s-]\d{4}[\s-]\d{4}(?!\d)/g;

/** Card numbers, UPI ids, OTPs and Aadhaar-like ids: never needed by the bot, the model or staff tools. */
export function maskSecrets(text: string) {
  return text
    .replace(UPI, "[upi]")
    .replace(OTP, (_, w, gap) => `${w}${gap}[secret]`)
    .replace(AADHAAR, "[id]")
    .replace(CARD, (m) => (m.replace(/\D/g, "").length >= 13 ? "[card]" : m));
}

/** Masks contact and payment details before text reaches the model, logs or staff tools. */
export function maskPII(text: string) {
  return maskSecrets(text)
    .replace(EMAIL, "[email]")
    .replace(PHONE, (m) => `[phone …${m.replace(/\D/g, "").slice(-2)}]`);
}

/** Compact, masked copy of a tool result for the replay log. */
export function digest(v: unknown, depth = 0): unknown {
  if (typeof v === "string") return maskPII(v.slice(0, 120));
  if (Array.isArray(v)) return v.slice(0, 5).map((x) => digest(x, depth + 1));
  if (v && typeof v === "object")
    return depth > 2
      ? "…"
      : Object.fromEntries(
          Object.entries(v)
            .slice(0, 12)
            .map(([k, x]) => [k, digest(x, depth + 1)]),
        );
  return v;
}
