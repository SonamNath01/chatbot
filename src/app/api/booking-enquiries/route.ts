import { z } from "zod";
import { createEnquiry } from "@/lib/booking/enquiries";
import { GSTIN, IndianMobile } from "@/lib/booking/schemas";
import { ok, parseJson, rateLimit, route } from "@/lib/http";

const Body = z
  .object({
    kind: z.enum(["birthday", "school", "company", "private", "corporate_bulk"]),
    cinemaId: z.uuid().optional().nullable(),
    name: z.string().trim().min(2, "Tell us your name.").max(80),
    phone: IndianMobile,
    email: z.email().max(200).optional().nullable().or(z.literal("")),
    company: z.string().trim().max(120).optional().nullable(),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(GSTIN, "Enter a valid 15-character GSTIN.")
      .optional()
      .nullable()
      .or(z.literal("")),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .nullable()
      .or(z.literal("")),
    guests: z.number().int().min(1).max(2000).optional().nullable(),
    message: z.string().trim().max(1000).default(""),
  })
  .refine((v) => v.kind !== "corporate_bulk" || (v.company && (v.guests ?? 0) > 10), {
    message: "Add the company name and more than 10 guests for a bulk booking.",
    path: ["company"],
  });

/** Private screenings, parties, school trips and corporate bulk bookings go to sales. */
export const POST = route(async (req: Request) => {
  await rateLimit("enquiry", 5, 3600);
  const body = await parseJson(req, Body);
  const row = await createEnquiry({
    ...body,
    email: body.email || null,
    gstin: body.gstin || null,
    date: body.date || null,
  });
  return ok({ ref: row.ref });
});
