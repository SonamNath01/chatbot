import { beforeEach, describe, expect, it } from "vitest";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { findBookingByCodeAndContact } from "@/lib/booking/lookup";
import { TOOLS } from "@/lib/bot/tools";
import { resetFixtures } from "../helpers/fixtures";
import { toolContext } from "../bot/helpers";

let code = "";

beforeEach(async () => {
  const fx = await resetFixtures();
  await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: "victim" });
  const b = await createBooking({
    showId: fx.show.id,
    sessionId: "victim",
    contact: { phone: "9876543210" },
  });
  await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_lookup" });
  code = b.code;
});

describe("booking look-up brute force", () => {
  it("locks a booking code after 10 tries, whatever IP or session they come from", async () => {
    for (let i = 0; i < 10; i++)
      expect(
        await findBookingByCodeAndContact(code, `98000000${String(i).padStart(2, "0")}`),
      ).toBeNull();
    await expect(findBookingByCodeAndContact(code, "9876543210")).rejects.toMatchObject({
      status: 429,
    });
  });

  it("locks a phone number after 10 code guesses", async () => {
    for (let i = 0; i < 10; i++) await findBookingByCodeAndContact(`IVZZZZ${i}A`, "9876543210");
    await expect(findBookingByCodeAndContact(code, "9876543210")).rejects.toMatchObject({
      status: 429,
    });
  });

  it("the chat tool shares the same limit across fresh conversations", async () => {
    for (let i = 0; i < 10; i++) {
      const tc = await toolContext();
      await TOOLS.get_booking.run(
        { booking_code: code, phone: `98100000${String(i).padStart(2, "0")}` },
        tc,
      );
    }
    const r = await TOOLS.get_booking.run(
      { booking_code: code, phone: "9876543210" },
      await toolContext(),
    );
    expect(r.data).toMatchObject({ found: false, error: "too_many_attempts" });
  });
});
