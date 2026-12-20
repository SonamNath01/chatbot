import { describe, expect, it, vi } from "vitest";
import { verifyBookingAccess, verifyBookingView } from "@/lib/booking/tickets";

const sent = vi.hoisted(() => [] as unknown[]);
vi.mock("@/lib/notify/send", async (orig) => ({
  ...(await orig<typeof import("@/lib/notify/send")>()),
  notify: async (n: unknown) => {
    sent.push(n);
    return { whatsapp: "sink" };
  },
}));
const ID = "11111111-2222-4333-8444-555555555555";
vi.mock("@/lib/booking/lookup", () => ({
  getBookingView: async () => ({
    id: ID,
    status: "paid",
    contact: { phone: "+919876500200", name: "Owner", email: "o@x.in" },
    film: { title: "Film" },
    show: { startsAt: new Date().toISOString() },
    cinema: { name: "Max" },
    seats: [{ label: "D1" }],
  }),
}));
vi.mock("@/lib/account/profile", async (orig) => ({
  ...(await orig<typeof import("@/lib/account/profile")>()),
  getProfile: async () => null,
}));

const { sendToFriend } = await import("@/lib/account/bookings");

describe("send a ticket to a friend", () => {
  it("sends a view-only link, not the owner's full access token", async () => {
    await sendToFriend("+919876500200", ID, { phone: "+919876500201" });
    const tokens = [...JSON.stringify(sent).matchAll(/[?&]t=([\w.-]+)/g)].map((m) => m[1]);
    expect(tokens.length).toBeGreaterThan(0);
    for (const t of tokens) {
      expect(verifyBookingAccess(t, ID)).toBe(false);
      expect(verifyBookingView(t, ID)).toBe(true);
    }
  });
});
