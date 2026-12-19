import { beforeEach, describe, expect, it } from "vitest";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { TOOLS } from "@/lib/bot/tools";
import { resetFixtures } from "../helpers/fixtures";
import { toolContext } from "../bot/helpers";

let code = "";

beforeEach(async () => {
  const fx = await resetFixtures();
  await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: "owner" });
  const b = await createBooking({
    showId: fx.show.id,
    sessionId: "owner",
    contact: { phone: "9876543210" },
  });
  await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_wa" });
  code = b.code;
});

describe("WhatsApp look-up", () => {
  it("only finds bookings made with the sender's own number", async () => {
    const stranger = await toolContext({ channel: "whatsapp" });
    stranger.conv.externalId = "919000011111";
    const r = await TOOLS.get_booking.run({ booking_code: code, phone: "9876543210" }, stranger);
    expect(r.data.found).toBe(false);
    expect(stranger.ctx.verifiedBookingIds ?? []).toHaveLength(0);
    expect((await TOOLS.quote_cancellation.run({ booking: code }, stranger)).data.error).toBe(
      "not_verified",
    );

    const owner = await toolContext({ channel: "whatsapp" });
    owner.conv.externalId = "919876543210";
    expect((await TOOLS.get_booking.run({ booking_code: code }, owner)).data.found).toBe(true);
  });
});
