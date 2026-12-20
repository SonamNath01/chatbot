import { eq, sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { setLLMForTesting, type LLM } from "@/lib/ai/gemini";
import {
  acknowledge,
  approveResolution,
  createComplaint,
  findComplaintForCustomer,
  giveFeedback,
  proposeResolution,
  reply,
  runEscalation,
  staffCanSee,
} from "@/lib/care/complaints";
import {
  currentConsent,
  hasConsent,
  recordConsent,
  sendParentOtp,
  verifiedGuardian,
  verifyParentOtp,
} from "@/lib/care/consent";
import { openContact } from "@/lib/care/pii";
import { createBooking } from "@/lib/booking/checkout";
import { fulfilPayment } from "@/lib/booking/fulfil";
import { holdSeats } from "@/lib/booking/holds";
import { goodwillRefund } from "@/lib/booking/refunds";
import type { StaffContext } from "@/lib/staff";
import { resetFixtures } from "../helpers/fixtures";

const manager: StaffContext = {
  userId: "u1",
  name: "Harshad Joshi",
  email: "m@x",
  role: "manager",
  cinemaId: null,
};
const events = async (id: string) =>
  db
    .select()
    .from(schema.complaintEvents)
    .where(sql`complaint_id = ${id}`)
    .orderBy(schema.complaintEvents.createdAt);

beforeEach(async () => {
  await resetFixtures();
  await db.execute(sql`truncate consent_records, rights_requests, parent_otps, complaints cascade`);
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => setLLMForTesting(undefined));

describe("consent", () => {
  it("logs every change append-only and answers hasConsent from the latest row", async () => {
    const phone = "+919800000001";
    expect(await hasConsent(phone, "marketing")).toBe(false);
    expect(await hasConsent(phone, "booking")).toBe(true);
    await recordConsent([phone], { marketing: true, whatsapp: false }, "popup");
    expect(await hasConsent("98000 00001", "marketing")).toBe(true);
    await recordConsent([phone], { marketing: true, whatsapp: false }, "centre");
    await recordConsent([phone], { marketing: false }, "centre");
    expect(await hasConsent(phone, "marketing")).toBe(false);
    const rows = await db.select().from(schema.consentRecords);
    expect(rows.every((r) => r.subject.startsWith("m:") && !r.subject.includes("9800000001"))).toBe(
      true,
    );
    expect(rows.map((r) => `${r.purpose}:${r.granted}`).sort()).toEqual(
      ["booking:true", "marketing:false", "marketing:true", "whatsapp:false"].sort(),
    );
    expect((await currentConsent(phone)).personalisation).toBeNull();
  });

  it("verifies a parent's code before a minor's consent counts", async () => {
    const sent = await sendParentOtp("sess1", "9811111111");
    expect(sent?.devCode).toMatch(/^\d{6}$/);
    expect(await verifyParentOtp("sess2", sent!.id, sent!.devCode!)).toBe("expired");
    expect(await verifyParentOtp("sess1", sent!.id, "000000")).toBe("wrong");
    expect(await verifiedGuardian("sess1", sent!.id)).toBeNull();
    expect(await verifyParentOtp("sess1", sent!.id, sent!.devCode!)).toBe("ok");
    expect(await verifiedGuardian("sess1", sent!.id)).toBe("+919811111111");
    const [row] = await db.select().from(schema.parentOtps);
    expect(row.phoneEnc).not.toContain("9811111111");
  });
});

describe("complaints", () => {
  it("raises, routes, notifies, acknowledges, resolves with a coupon and reopens", async () => {
    const { complaint: c, token } = await createComplaint({
      category: "payment",
      description: "Money was taken twice for one booking",
      channel: "web",
      phone: "9822222222",
      email: "a@b.in",
    });
    expect(c.ref).toMatch(/^MC-\d{4}-[A-Z2-9]{6}$/);
    expect(c.phoneEnc).not.toContain("9822222222");
    expect(openContact(c)).toEqual({ phone: "+919822222222", email: "a@b.in" });
    expect(c.team).toBe("finance");
    expect(c.resolveTargetAt.getTime() - c.createdAt.getTime()).toBe(24 * 3600_000);
    const created = await events(c.id);
    const notified = created.find((e) => e.kind === "notified")!;
    expect(notified.meta).toEqual({ whatsapp: "log", email: "log" });
    expect(notified.body).toContain(c.ref);

    expect(await findComplaintForCustomer(c.ref, { contact: "9899999999" })).toBeNull();
    expect((await findComplaintForCustomer(c.ref, { contact: "+91 98222 22222" }))?.id).toBe(c.id);
    expect((await findComplaintForCustomer(c.ref, { token }))?.id).toBe(c.id);

    const acked = await acknowledge(c, manager);
    expect(acked.status).toBe("acknowledged");
    await proposeResolution(acked, manager, {
      kind: "coupon",
      note: "Sorry about that.",
      amountPaise: 20000,
    });
    const fresh = (await db.query.complaints.findFirst({ where: sql`id = ${c.id}` }))!;
    const done = await approveResolution(fresh, manager);
    expect(done.status).toBe("resolved");
    expect(done.resolution?.couponCode).toBe(`SORRY${c.ref.slice(-6)}`);
    const offer = await db.query.offers.findFirst({
      where: sql`code = ${done.resolution!.couponCode}`,
    });
    expect(offer?.usageLimit).toBe(1);

    const reopened = await giveFeedback(done, false);
    expect(reopened.status).toBe("reopened");
    expect(reopened.reopenCount).toBe(1);
    expect((await giveFeedback(done, true)).status).toBe("resolved");
    await proposeResolution(reopened, manager, { kind: "apology", note: "We fixed it." });
    const again = (await db.query.complaints.findFirst({ where: sql`id = ${c.id}` }))!;
    expect((await approveResolution(again, manager)).status).toBe("resolved");
    expect(await approveResolution(again, manager)).toBe(again);
  });

  it("refunds a complaint as goodwill without cancelling the booking", async () => {
    const fx = await resetFixtures();
    await holdSeats({ showId: fx.show.id, seatIds: [fx.seats[20].id], sessionId: "g" });
    const b = await createBooking({
      showId: fx.show.id,
      sessionId: "g",
      contact: { phone: "9822222222" },
    });
    await fulfilPayment({ orderId: b.payment.orderId, providerPaymentId: "pay_test_g" });
    const { complaint: c } = await createComplaint({
      category: "payment",
      description: "Broken recliner all film",
      channel: "web",
      phone: "9822222222",
      bookingCode: b.code,
    });
    await proposeResolution(c, manager, { kind: "refund", note: "Sorry", amountPaise: 10000 });
    const fresh = (await db.query.complaints.findFirst({ where: sql`id = ${c.id}` }))!;
    expect((await approveResolution(fresh, manager)).status).toBe("resolved");
    const booking = await db.query.bookings.findFirst({
      where: eq(schema.bookings.id, b.bookingId),
    });
    expect(booking?.status).toBe("paid");
    const [change] = await db
      .select()
      .from(schema.bookingChanges)
      .where(eq(schema.bookingChanges.bookingId, b.bookingId));
    expect(change).toMatchObject({
      kind: "goodwill",
      refundPaise: 10000,
      refundStatus: "processed",
    });
    await expect(goodwillRefund(b.bookingId, b.amountPaise, "x")).rejects.toMatchObject({
      code: "INVALID_STATE",
    });
  });

  it("translates Hindi for staff and replies in Hindi, falling back to the original without AI", async () => {
    const calls: string[] = [];
    const fake: LLM = {
      name: "fake",
      async generate(req) {
        calls.push(req.system);
        const text = req.system.includes("English")
          ? "The AC was not working"
          : "हम इसे ठीक कर रहे हैं";
        return { text, calls: [], parts: [{ text }], usage: { input: 1, output: 1, total: 2 } };
      },
    };
    setLLMForTesting(fake);
    const { complaint: c } = await createComplaint({
      category: "other",
      description: "हॉल में एसी काम नहीं कर रहा था, बहुत गर्मी थी",
      channel: "web",
      phone: "9833333333",
    });
    expect(c.language).toBe("hi");
    expect(c.translation).toBe("The AC was not working");
    await reply(c, manager, "We are fixing it");
    const r = (await events(c.id)).find((e) => e.kind === "reply")!;
    expect(r.body).toBe("हम इसे ठीक कर रहे हैं");
    expect(r.original).toBe("We are fixing it");

    setLLMForTesting(null);
    const { complaint: d } = await createComplaint({
      category: "other",
      description: "હોલમાં ખૂબ ગંદકી હતી",
      channel: "web",
      phone: "9833333334",
    });
    expect(d.language).toBe("gu");
    expect(d.translation).toBeNull();
    await reply(d, manager, "Sorry");
    expect((await events(d.id)).find((e) => e.kind === "reply")!.body).toBe("Sorry");
  });

  it("keeps anonymous safety reports at the top and away from cinema staff", async () => {
    const { complaint: s } = await createComplaint({
      category: "safety",
      description: "Someone kept following me in the lobby",
      channel: "safety",
      anonymous: true,
      phone: "9844444444",
    });
    expect(s.phoneEnc).toBeNull();
    expect(s.phoneHash).toBeNull();
    expect(s.level).toBe(2);
    expect(s.team).toBe("senior_management");
    expect(staffCanSee(manager, s)).toBe(false);
    expect(staffCanSee({ ...manager, role: "super_admin" }, s)).toBe(true);
    expect(await findComplaintForCustomer(s.ref, { contact: "9844444444" })).toBeNull();
  });

  it("escalates on the cron as deadlines near", async () => {
    const createdAt = new Date(Date.now() - 3 * 3600_000);
    const { complaint: c } = await createComplaint({
      category: "cleanliness",
      description: "Seats were sticky and dirty",
      channel: "web",
      email: "x@y.in",
      now: createdAt,
    });
    expect(c.level).toBe(0);
    const r = await runEscalation();
    expect(r.escalated).toContain(c.ref);
    const after = (await db.query.complaints.findFirst({ where: sql`id = ${c.id}` }))!;
    expect(after.level).toBe(1);
    expect((await runEscalation()).escalated).not.toContain(c.ref);
    const later = await runEscalation(new Date(createdAt.getTime() + 37 * 3600_000));
    expect(later.escalated).toContain(c.ref);
  });
});

describe("privacy desk", () => {
  it("lists requests and consent with masked mobiles and closes a request", async () => {
    const { consentLog, createRightsRequest, deskRightsRequests, updateRightsRequest } =
      await import("@/lib/care/privacy");
    const r = await createRightsRequest("+919800000002", "access", "copy please", "en");
    await recordConsent(["+919800000002"], { marketing: true }, "popup");
    const [row] = await deskRightsRequests();
    expect(row).toMatchObject({ ref: r.ref, status: "open", late: false });
    expect(row.phone).not.toContain("98000000");
    expect(row).not.toHaveProperty("phoneEnc");
    const log = await consentLog();
    expect(log.length).toBe(2);
    expect(log.every((l) => l.who && !l.who.includes("98000000"))).toBe(true);
    const done = await updateRightsRequest(r.id, "Meera", { status: "done", response: "Sent." });
    expect(done?.closedAt).toBeInstanceOf(Date);
    expect(done?.handledBy).toBe("Meera");
  });
});
