import { createHmac } from "node:crypto";
import { safeEqual } from "@/lib/booking/tickets";

/** Twilio's request signature: HMAC-SHA1 of the full URL plus every POST field, sorted by name. */
export function twilioSignature(url: string, params: Record<string, string>, token: string) {
  const data =
    url +
    Object.keys(params)
      .sort()
      .map((k) => k + params[k])
      .join("");
  return createHmac("sha1", token).update(data).digest("base64");
}

export const verifyTwilio = (
  url: string,
  params: Record<string, string>,
  header: string | null,
  token: string | undefined,
) => !!token && !!header && safeEqual(twilioSignature(url, params, token), header);

const esc = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

type Line = [lang: "en-IN" | "hi-IN" | "gu-IN", text: string];
const say = (lines: Line[]) =>
  lines.map(([l, t]) => `<Say language="${l}">${esc(t)}</Say>`).join("");
export const twiml = (body: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, {
    headers: { "content-type": "text/xml; charset=utf-8" },
  });

export const MENU: Line[] = [
  [
    "en-IN",
    "Welcome to Max Cinema. Press 1 to get a booking link on WhatsApp. Press 2 to talk to the box office.",
  ],
  [
    "hi-IN",
    "मैक्स सिनेमा में आपका स्वागत है। व्हाट्सऐप पर बुकिंग लिंक के लिए 1 दबाइए। बॉक्स ऑफिस से बात करने के लिए 2 दबाइए।",
  ],
  [
    "gu-IN",
    "મેક્સ સિનેમામાં આપનું સ્વાગત છે. વોટ્સએપ પર બુકિંગ લિંક માટે 1 દબાવો. બોક્સ ઓફિસ સાથે વાત કરવા 2 દબાવો.",
  ],
];
export const SENT: Line[] = [
  ["en-IN", "Done. Maxi has sent you a booking link. Goodbye."],
  ["hi-IN", "हो गया। मैक्सी ने आपको बुकिंग लिंक भेज दिया है।"],
  ["gu-IN", "થઈ ગયું. મેક્સીએ તમને બુકિંગ લિંક મોકલી છે."],
];
export const CLOSED: Line[] = [
  [
    "en-IN",
    "The box office can't take calls right now. Press 1 next time for a booking link. Goodbye.",
  ],
  ["hi-IN", "बॉक्स ऑफिस अभी कॉल नहीं ले सकता। बुकिंग लिंक के लिए अगली बार 1 दबाइए।"],
  ["gu-IN", "બોક્સ ઓફિસ અત્યારે કૉલ લઈ શકતી નથી. બુકિંગ લિંક માટે આવતી વખતે 1 દબાવો."],
];

export const menu = (action: string) =>
  `<Gather numDigits="1" timeout="6" action="${esc(action)}" method="POST">${say(MENU)}</Gather><Redirect method="POST">${esc(action)}</Redirect>`;
export const speak = (lines: Line[]) => say(lines) + "<Hangup/>";
export const dial = (phone: string) => `<Dial timeout="25">${esc(phone)}</Dial>`;
