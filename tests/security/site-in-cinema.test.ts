import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { createBooking } from "@/lib/booking/checkout";
import { holdSeats } from "@/lib/booking/holds";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "./admin-session";

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ cookie: (globalThis as { staffCookie?: string }).staffCookie ?? "" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, updateTag: () => {} }));

const { updateLostItem, updateCinemaAlert, saveIncident } =
  await import("@/app/admin/(panel)/in-cinema/actions");
let own = "";
let lostId = "";
let alertId = "";

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
};

describe("/admin/in-cinema", () => {
  beforeAll(async () => {
    const fx = await resetFixtures();
    await clearStaffUsers();
    own = fx.cinema.id;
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
    const [l] = await db
      .insert(schema.lostItems)
      .values({
        ref: "LF-TEST01",
        cinemaId: other.id,
        item: "Phone",
        lostOn: "2026-12-19",
        name: "Guest",
        mobile: "+919876500001",
        consent: true,
      })
      .returning();
    lostId = l.id;
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[0].id], sessionId: "c".repeat(32) });
    const { bookingId } = await createBooking({
      showId: fx.show.id,
      sessionId: "c".repeat(32),
      contact: { phone: "9876500003" },
    });
    const [a] = await db
      .insert(schema.cinemaAlerts)
      .values({ bookingId, cinemaId: other.id, screen: "1", seats: "A1", kind: "ac" })
      .returning();
    alertId = a.id;
  });

  it("keeps a cinema's manager to their own cinema's lost items and seat alerts", async () => {
    await signInAs("manager", own);
    const r = await updateLostItem(null, form({ id: lostId, status: "closed" }));
    expect(r.ok).toBe(false);
    const a = await updateCinemaAlert(null, form({ id: alertId, status: "resolved" }));
    expect(a.ok).toBe(false);
    const row = await db.query.lostItems.findFirst({ where: eq(schema.lostItems.id, lostId) });
    expect(row?.status).toBe("reported");
  });

  it("lets only head office switch the chain-wide status incident", async () => {
    const down = {
      active: true,
      level: "down" as const,
      parts: ["booking" as const],
      message: { en: "Booking is down", hi: "", gu: "" },
    };
    await signInAs("manager", own);
    expect((await saveIncident(down)).ok).toBe(false);
    await signInAs("manager", null);
    expect((await saveIncident(down)).ok).toBe(true);
  });
});

describe("offer campaigns", () => {
  it("go out chain-wide, so only head office can send them", async () => {
    vi.doMock("next/server", async (orig) => ({
      ...(await orig<typeof import("next/server")>()),
      after: () => {},
    }));
    const { sendOfferCampaign } = await import("@/app/admin/(panel)/campaigns/actions");
    const c = {
      title: { en: "Half price", hi: "आधी कीमत", gu: "અડધી કિંમત" },
      body: { en: "Tickets at half price", hi: "आधी कीमत पर टिकट", gu: "અડધી કિંમતે ટિકિટ" },
      url: "/offers",
    };
    await signInAs("manager", own);
    expect((await sendOfferCampaign(c)).ok).toBe(false);
    await signInAs("manager", null);
    expect((await sendOfferCampaign(c)).ok).toBe(true);
  });
});
