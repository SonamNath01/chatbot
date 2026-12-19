import { z } from "zod";

/** Simulator numbers: +91 90000 xxxxx. Only conversations started through the simulator are captured. */
export const SimPhone = z.string().regex(/^9190000\d{5}$/, "Not a simulator number");

export const newSimPhone = () =>
  `9190000${String(Math.floor(Math.random() * 100000)).padStart(5, "0")}`;

export const SimSend = z.object({
  phone: SimPhone,
  name: z.string().trim().max(40).optional(),
  message: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("text"), text: z.string().trim().min(1).max(2000) }),
    z.object({
      kind: z.literal("reply"),
      id: z.string().min(1).max(256),
      title: z.string().max(72),
      via: z.enum(["list", "button"]),
    }),
  ]),
});
export type SimSend = z.infer<typeof SimSend>;

/** The same envelope Meta posts to the webhook. */
export function simEnvelope(s: SimSend, messageId: string, now = new Date()) {
  const m = s.message;
  const message =
    m.kind === "text"
      ? { type: "text", text: { body: m.text } }
      : {
          type: "interactive",
          interactive:
            m.via === "list"
              ? { type: "list_reply", list_reply: { id: m.id, title: m.title } }
              : { type: "button_reply", button_reply: { id: m.id, title: m.title } },
        };
  return {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "SIMULATOR",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { display_phone_number: "SIMULATOR", phone_number_id: "SIMULATOR" },
              contacts: [{ wa_id: s.phone, profile: { name: s.name || "Simulator" } }],
              messages: [
                {
                  from: s.phone,
                  id: messageId,
                  timestamp: String(Math.floor(now.getTime() / 1000)),
                  ...message,
                },
              ],
            },
          },
        ],
      },
    ],
  };
}
