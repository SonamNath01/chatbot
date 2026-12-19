import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { mergeBookingSettings, type BookingSettings } from "./config";

let cache: { at: number; value: BookingSettings } | null = null;

export async function getBookingSettings(): Promise<BookingSettings> {
  if (cache && Date.now() - cache.at < 30_000) return cache.value;
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, "booking") });
  const value = mergeBookingSettings(row?.value as Partial<BookingSettings> | undefined);
  cache = { at: Date.now(), value };
  return value;
}

export const invalidateBookingSettings = () => {
  cache = null;
};
