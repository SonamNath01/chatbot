const PATTERNS: { kind: string; re: RegExp; keep: boolean }[] = [
  { kind: "card", re: /\b(?:\d[ -]?){13,19}\b/g, keep: false },
  { kind: "aadhaar", re: /\b[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}\b/g, keep: false },
  { kind: "pan", re: /\b[A-Z]{5}\d{4}[A-Z]\b/g, keep: false },
  {
    kind: "upi",
    re: /\b[\w.-]{2,}@(?:ok\w+|ybl|ibl|axl|upi|paytm|apl|icici|hdfcbank|sbi)\b/gi,
    keep: false,
  },
  { kind: "email", re: /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, keep: true },
  { kind: "phone", re: /(?:\+?91[ -]?)?\b[6-9]\d{4}[ -]?\d{5}\b/g, keep: true },
];

/**
 * Replaces personal details with placeholders before text reaches the model. Phones and emails get
 * numbered tokens that `unmask` turns back into the real value in tool arguments and replies;
 * card, Aadhaar, PAN and UPI ids are removed for good.
 */
export function maskPII() {
  const tokens = new Map<string, string>();
  const byValue = new Map<string, string>();
  const mask = (text: string) =>
    PATTERNS.reduce(
      (t, p) =>
        t.replace(p.re, (m) => {
          if (!p.keep) return `[${p.kind} removed]`;
          const key = p.kind === "phone" ? m.replace(/\D/g, "").slice(-10) : m.toLowerCase();
          let token = byValue.get(key);
          if (!token) {
            const n = [...tokens.keys()].filter((k) => k.startsWith(`[${p.kind} `)).length + 1;
            token = `[${p.kind} ${n}]`;
            byValue.set(key, token);
            tokens.set(token, m);
          }
          return token;
        }),
      text,
    );
  const unmask = (text: string) =>
    text.replace(/\[(?:phone|email) \d+\]/g, (t) => tokens.get(t) ?? t);
  return { mask, unmask, maskDeep: deep(mask), unmaskDeep: deep(unmask) };
}

const deep =
  (fn: (s: string) => string) =>
  <T>(v: T): T =>
    typeof v === "string"
      ? (fn(v) as T)
      : Array.isArray(v)
        ? (v.map(deep(fn)) as T)
        : v && typeof v === "object"
          ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(fn)(x)])) as T)
          : v;
