import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { personalOffers } from "@/lib/bot/choose";
import type { ToolContext } from "@/lib/bot/types";
import { createBooking } from "@/lib/booking/checkout";
import { holdSeats } from "@/lib/booking/holds";
import { resetFixtures } from "../helpers/fixtures";

const VICTIM = "+919876500077";
const tc = (phone: string) =>
  ({
    conv: { channel: "web", externalId: null, userId: null },
    ctx: { personalOffersConsent: true, contact: { phone, email: null, name: null } },
    sessionId: "e".repeat(32),
    channel: "web",
    language: "en",
    lang: "en",
    userText: "",
    baseUrl: "http://localhost",
  }) as unknown as ToolContext;

describe("personal offers", () => {
  beforeAll(async () => {
    const fx = await resetFixtures();
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: "v".repeat(32) });
    const { bookingId } = await createBooking({
      showId: fx.show.id,
      sessionId: "v".repeat(32),
      contact: { phone: VICTIM },
    });
    await db
      .update(schema.bookings)
      .set({ status: "paid" })
      .where(eq(schema.bookings.id, bookingId));
  });

  it("don't read the booking history of a mobile typed into chat but never verified", async () => {
    const r = await personalOffers(tc(VICTIM));
    expect(r.data.visits).toBe(0);
    expect(r.data.personal).toBe(false);
  });
});
