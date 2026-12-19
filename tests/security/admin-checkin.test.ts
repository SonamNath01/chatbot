import { beforeAll, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { signTicket } from "@/lib/booking/tickets";
import { POST } from "@/app/api/admin/check-in/route";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "./admin-session";

let fx: Awaited<ReturnType<typeof resetFixtures>>;
let other: string;

async function booking(code: string, status: "paid" | "cancelled") {
  const [b] = await db
    .insert(schema.bookings)
    .values({
      code,
      serial: code,
      sessionId: "s",
      showId: fx.show.id,
      status,
      channel: "web",
      seatCount: 1,
      totalPaise: 20000,
      contactName: "Asha Patel",
      breakdown: { seats: [{ label: "A1" }] } as never,
    })
    .returning();
  return b;
}

const scan = async (cookie: string, code: string) =>
  (await POST(
    new Request("http://localhost/api/admin/check-in", {
      method: "POST",
      headers: { cookie, "content-type": "application/json" },
      body: JSON.stringify({ code }),
    }),
    {},
  ).then((r) => r.json())) as { result: string; booking: unknown };

beforeAll(async () => {
  fx = await resetFixtures({ hoursAhead: 1 });
  await clearStaffUsers();
  const [c] = await db
    .insert(schema.cinemas)
    .values({ ...fx.cinema, id: undefined, slug: "other", shortCode: "OTH", name: "Other" })
    .returning();
  other = c.id;
});

describe("check-in", () => {
  it("admits a genuine ticket once and refuses forged, replayed and cancelled ones", async () => {
    const s = await signInAs("box_office", fx.cinema.id);
    const paid = await booking("IVPAID01", "paid");
    const cancelled = await booking("IVCANC01", "cancelled");
    const qr = signTicket(paid.id, paid.code);
    expect((await scan(s!.cookie, qr.slice(0, -2) + "xx")).result).toBe("refused");
    expect((await scan(s!.cookie, `IVL1.${paid.id}.IVOTHER1.${qr.split(".")[3]}`)).result).toBe(
      "refused",
    );
    expect((await scan(s!.cookie, qr)).result).toBe("admitted");
    expect((await scan(s!.cookie, qr)).result).toBe("already");
    expect((await scan(s!.cookie, signTicket(cancelled.id, cancelled.code))).result).toBe(
      "refused",
    );
  });

  it("refuses another cinema's ticket without showing its details", async () => {
    const s = await signInAs("box_office", other);
    const b = await booking("IVPAID02", "paid");
    const r = await scan(s!.cookie, b.code);
    expect(r.result).toBe("refused");
    expect(r.booking).toBeNull();
    const after = await db.query.bookings.findFirst({ where: (x, { eq }) => eq(x.id, b.id) });
    expect(after?.status).toBe("paid");
  });
});
