import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { signBookingAccess } from "@/lib/booking/tickets";
import { resetFixtures } from "../helpers/fixtures";

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-ivl-sid": "d".repeat(32) }),
  cookies: async () => ({ get: () => undefined }),
}));

const { GET } = await import("@/app/api/tickets/[bookingId]/ics/route");

describe("calendar file", () => {
  it("can't be split into extra calendar lines by a film title", async () => {
    const fx = await resetFixtures();
    await db
      .update(schema.films)
      .set({ title: "Evil\rATTENDEE:mailto:x@evil.example\r\nX" })
      .where(eq(schema.films.id, fx.film.id));
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: "owner" });
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "owner",
      contact: { phone: "9876500003" },
    });
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_ics" });
    const url = `http://localhost/api/tickets/${b.bookingId}/ics?t=${signBookingAccess(b.bookingId)}`;
    const res = await GET(new Request(url), {
      params: Promise.resolve({ bookingId: b.bookingId }),
    });
    expect(res.status).toBe(200);
    const lines = (await res.text()).split("\r\n");
    expect(lines.some((l) => l.startsWith("ATTENDEE"))).toBe(false);
    expect(lines.every((l) => !l.includes("\r") && !l.includes("\n"))).toBe(true);
  });
});
