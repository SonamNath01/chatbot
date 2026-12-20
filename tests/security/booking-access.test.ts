import { beforeAll, describe, expect, it, vi } from "vitest";
import { createBooking } from "@/lib/booking/checkout";
import { holdSeats } from "@/lib/booking/holds";
import { signBookingAccess } from "@/lib/booking/tickets";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "./admin-session";

let incoming = new Headers();
vi.mock("next/headers", () => ({
  headers: async () => incoming,
  cookies: async () => ({ get: () => undefined }),
}));

const { canAccessBooking } = await import("@/lib/booking/access");
const owner = "a".repeat(32);
const stranger = "b".repeat(32);
let bookingId = "";
let otherId = "";

describe("booking access", () => {
  beforeAll(async () => {
    const fx = await resetFixtures();
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: owner });
    bookingId = (
      await createBooking({
        showId: fx.show.id,
        sessionId: owner,
        contact: { phone: "9876500001" },
      })
    ).bookingId;
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[1].id], sessionId: stranger });
    otherId = (
      await createBooking({
        showId: fx.show.id,
        sessionId: stranger,
        contact: { phone: "9876500002" },
      })
    ).bookingId;
  });

  const as = (sid: string) => (incoming = new Headers({ "x-ivl-sid": sid }));

  it("lets the booking session in", async () => {
    as(owner);
    expect((await canAccessBooking(bookingId)).allowed).toBe(true);
  });

  it("keeps another session out without a token", async () => {
    as(stranger);
    expect((await canAccessBooking(bookingId)).allowed).toBe(false);
  });

  it("accepts a valid token from any session", async () => {
    as(stranger);
    expect((await canAccessBooking(bookingId, signBookingAccess(bookingId))).allowed).toBe(true);
  });

  it("rejects wrong, expired, re-dated and cross-booking tokens", async () => {
    as(stranger);
    const [, , sig] = signBookingAccess(bookingId).split(".");
    const expired = signBookingAccess(bookingId, -10);
    const redated = `${bookingId}.9999999999.${sig}`;
    const cross = signBookingAccess(otherId).replace(otherId, bookingId);
    for (const t of ["garbage", expired, redated, cross, ""])
      expect((await canAccessBooking(bookingId, t)).allowed).toBe(false);
  });

  it("treats a malformed id as not found instead of a database error", async () => {
    as(stranger);
    await expect(canAccessBooking("not-a-uuid")).resolves.toEqual({
      booking: null,
      allowed: false,
    });
  });

  it("gives staff no customer-side access (analysts and other cinemas could cancel through it)", async () => {
    await clearStaffUsers();
    for (const role of ["analyst", "box_office", "super_admin"] as const) {
      const { cookie } = (await signInAs(role))!;
      incoming = new Headers({ "x-ivl-sid": stranger, cookie });
      expect((await canAccessBooking(bookingId)).allowed).toBe(false);
    }
  });
});
