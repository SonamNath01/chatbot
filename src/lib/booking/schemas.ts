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
  redeem: z
    .object({
      giftCard: z.string().trim().max(32).optional(),
      points: z.number().int().min(0).max(10_000_000).optional(),
      wallet: z.boolean().optional(),
    })
    .optional(),
});

export const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const CheckoutSchema = OrderSchema.extend({
  payMode: z.enum(["online", "counter", "split"]).optional(),
  business: z
    .object({
      company: z.string().trim().min(2).max(120),
      gstin: z.string().trim().toUpperCase().regex(GSTIN, "Enter a valid 15-character GSTIN."),
      address: z.string().trim().max(200).optional(),
    })
    .optional()
    .nullable(),
  fnbPickup: z.enum(["arrival", "interval"]).optional().nullable(),
  redeem: z
    .object({
      giftCard: z.string().trim().max(32).optional(),
      points: z.number().int().min(0).max(10_000_000).optional(),
      wallet: z.boolean().optional(),
    })
    .optional(),
});

export const IndianMobile = z
  .string()
  .trim()
  .transform((v) => v.replace(/\D/g, "").slice(-10))
  .refine((v) => /^[6-9]\d{9}$/.test(v), "Enter a 10-digit mobile number.")
  .transform((v) => `+91${v}`);
