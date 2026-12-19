import { z } from "zod";

export const OrderSchema = z.object({
  showId: z.uuid(),
  fnb: z
    .array(z.object({ itemId: z.uuid(), qty: z.number().int().min(0).max(20) }))
    .max(20)
    .optional(),
  offerCode: z.string().trim().max(32).optional().nullable(),
  cardBin: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
  idDeclared: z.enum(["student", "senior"]).optional(),
  contact: z
    .object({
      phone: z.string().trim().max(20).optional().nullable(),
      email: z.email().max(200).optional().nullable().or(z.literal("")),
      name: z.string().trim().max(80).optional().nullable(),
    })
    .optional(),
  language: z.enum(["en", "hi", "gu", "hinglish", "gujlish"]).optional(),
});
