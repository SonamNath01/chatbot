import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { holdSeats } from "@/lib/booking/holds";
import { invalidateBookingSettings } from "@/lib/booking/settings";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "./admin-session";

vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ get: () => undefined }),
}));

const { POST } = await import("@/app/api/payments/counter/settle/route");
let bookingId = "";
let otherCinema = "";
let ownCinema = "";

const settle = (cookie: string) =>
  POST(
    new Request("http://localhost/api/payments/counter/settle", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ bookingId }),
    }),
    { params: Promise.resolve({}) } as never,
  );

describe("counter settle", () => {
  beforeAll(async () => {
    const fx = await resetFixtures();
    invalidateBookingSettings();
    await clearStaffUsers();
    ownCinema = fx.cinema.id;
    const [other] = await db
      .insert(schema.cinemas)
      .values({
        slug: "other",
        cityId: fx.city.id,
        name: "Other",
        shortCode: "OTH",
        address: "x",
        lat: "23",
        lng: "72",
        phone: "+910000000001",
        openingHours: { open: "09:00", close: "23:00" },
      })
      .returning();
    otherCinema = other.id;
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: "c".repeat(32) });
    bookingId = (
      await createBooking({
        showId: fx.show.id,
        sessionId: "c".repeat(32),
        contact: { phone: "9876500003" },
        payMode: "counter",
      })
    ).bookingId;
  });

  it("refuses box office staff from another cinema", async () => {
    const { cookie } = (await signInAs("box_office", otherCinema))!;
    expect((await settle(cookie)).status).toBe(404);
    const b = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
    expect(b?.status).toBe("pending");
  });

  it("refuses analysts and lets the booking's own box office settle", async () => {
    expect((await settle((await signInAs("analyst"))!.cookie)).status).toBe(403);
    expect((await settle((await signInAs("box_office", ownCinema))!.cookie)).status).toBe(200);
  });
});
