import { beforeAll, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { resetFixtures } from "../helpers/fixtures";
import { clearStaffUsers, signInAs } from "./admin-session";

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ cookie: (globalThis as { staffCookie?: string }).staffCookie ?? "" }),
  cookies: async () => ({ get: () => undefined }),
}));
vi.mock("next/cache", () => ({
  revalidatePath: () => {},
  revalidateTag: () => {},
  updateTag: () => {},
}));

type Actions = Record<string, (...a: unknown[]) => Promise<{ ok: boolean; error?: string }>>;
const bookings = (await import("@/app/admin/(panel)/bookings/actions")) as unknown as Actions;
const bot = (await import("@/app/admin/(panel)/bot/actions")) as unknown as Actions;
const cinemas = (await import("@/app/admin/(panel)/cinemas/actions")) as unknown as Actions;
const films = (await import("@/app/admin/(panel)/films/actions")) as unknown as Actions;
const offers = (await import("@/app/admin/(panel)/offers/actions")) as unknown as Actions;
const policy = (await import("@/app/admin/(panel)/policy/actions")) as unknown as Actions;
const pricing = (await import("@/app/admin/(panel)/pricing/actions")) as unknown as Actions;
const shows = (await import("@/app/admin/(panel)/shows/actions")) as unknown as Actions;
const staff = (await import("@/app/admin/(panel)/staff/actions")) as unknown as Actions;
const brand = (await import("@/app/admin/(panel)/brand/actions")) as unknown as Actions;
const canned = (await import("@/app/admin/(panel)/canned/actions")) as unknown as Actions;
const experiments = (await import("@/app/admin/(panel)/experiments/actions")) as unknown as Actions;
const notices = (await import("@/app/admin/(panel)/notices/actions")) as unknown as Actions;
const reports = (await import("@/app/admin/(panel)/reports/actions")) as unknown as Actions;
const security = (await import("@/app/admin/(panel)/security/actions")) as unknown as Actions;
const complaints = (await import("@/app/admin/(panel)/complaints/actions")) as unknown as Actions;
const learning = (await import("@/app/admin/(panel)/faq-learning/actions")) as unknown as Actions;
const inCinema = (await import("@/app/admin/(panel)/in-cinema/actions")) as unknown as Actions;
const languages = (await import("@/app/admin/(panel)/languages/actions")) as unknown as Actions;
const assist = (await import("@/app/admin/(panel)/assist/actions")) as unknown as Actions;
const campaigns = (await import("@/app/admin/(panel)/campaigns/actions")) as unknown as Actions;

type Role = "analyst" | "box_office" | "manager" | "super_admin";
const ALL: Role[] = ["analyst", "box_office", "manager", "super_admin"];
const BAD = "not-a-uuid";
const call =
  (fn: (...a: never[]) => Promise<unknown>, ...args: unknown[]) =>
  () =>
    fn(...(args as never[])) as Promise<{ ok: boolean; error?: string }>;

const MATRIX: [string, () => Promise<{ ok: boolean; error?: string }>, Role[]][] = [
  ["sendOfferCampaign", call(campaigns.sendOfferCampaign, {}), ["manager", "super_admin"]],
  [
    "acknowledgeComplaint",
    call(complaints.acknowledgeComplaint, BAD),
    ["box_office", "manager", "super_admin"],
  ],
  [
    "replyToComplaint",
    call(complaints.replyToComplaint, BAD, ""),
    ["box_office", "manager", "super_admin"],
  ],
  [
    "noteOnComplaint",
    call(complaints.noteOnComplaint, BAD, ""),
    ["box_office", "manager", "super_admin"],
  ],
  [
    "proposeComplaintResolution",
    call(complaints.proposeComplaintResolution, BAD, {}),
    ["box_office", "manager", "super_admin"],
  ],
  [
    "approveComplaintResolution",
    call(complaints.approveComplaintResolution, BAD),
    ["manager", "super_admin"],
  ],
  ["saveCareSettings", call(complaints.saveCareSettings, {}), ["super_admin"]],
  ["updatePrivacyRequest", call(complaints.updatePrivacyRequest, BAD, {}), ["super_admin"]],
  ["rejectDraft", call(learning.rejectDraft, BAD, "faq"), ["super_admin"]],
  ["approveFaqDraft", call(learning.approveFaqDraft, {}), ["super_admin"]],
  ["approveTranslation", call(learning.approveTranslation, {}), ["super_admin"]],
  ["approveContent", call(learning.approveContent, BAD), ["analyst", "manager", "super_admin"]],
  ["approveCoupon", call(learning.approveCoupon, BAD), ["manager", "super_admin"]],
  [
    "updateCinemaAlert",
    call(inCinema.updateCinemaAlert, null, new FormData()),
    ["box_office", "manager", "super_admin"],
  ],
  [
    "updateLostItem",
    call(inCinema.updateLostItem, null, new FormData()),
    ["box_office", "manager", "super_admin"],
  ],
  ["saveIncident", call(inCinema.saveIncident, {}), ["manager", "super_admin"]],
  ["reviewGlossary", call(languages.reviewGlossary, BAD), ["super_admin"]],
  ["signOffLanguage", call(languages.signOffLanguage, {}), ["super_admin"]],
  ["returnToDraft", call(languages.returnToDraft, BAD), ["super_admin"]],
  ["saveIslVideo", call(languages.saveIslVideo, {}), ["super_admin"]],
  ["getAssist", call(assist.getAssist, BAD), ["box_office", "manager", "super_admin"]],
  [
    "askStaffAssistant",
    call(assist.askStaffAssistant, ""),
    ["box_office", "manager", "super_admin"],
  ],
  [
    "resendBookingTicket",
    call(bookings.resendBookingTicket, {}),
    ["box_office", "manager", "super_admin"],
  ],
  [
    "cancelWithinPolicy",
    call(bookings.cancelWithinPolicy, {}),
    ["box_office", "manager", "super_admin"],
  ],
  ["manualRefund", call(bookings.manualRefund, {}), ["manager", "super_admin"]],
  ["saveBotSettings", call(bot.saveBotSettings, {}), ["super_admin"]],
  ["saveFaq", call(bot.saveFaq, {}), ["super_admin"]],
  ["setFaqActive", call(bot.setFaqActive, BAD, true), ["super_admin"]],
  ["deleteFaq", call(bot.deleteFaq, BAD), ["super_admin"]],
  ["saveCinema", call(cinemas.saveCinema, {}), ["manager", "super_admin"]],
  ["saveScreen", call(cinemas.saveScreen, {}), ["manager", "super_admin"]],
  ["saveLayout", call(cinemas.saveLayout, {}), ["manager", "super_admin"]],
  ["saveFilm", call(films.saveFilm, {}), ["manager", "super_admin"]],
  ["removeFilm", call(films.removeFilm, BAD), ["manager", "super_admin"]],
  ["saveOffer", call(offers.saveOffer, {}), ["manager", "super_admin"]],
  ["setOfferActive", call(offers.setOfferActive, BAD, true), ["manager", "super_admin"]],
  ["savePolicy", call(policy.savePolicy, {}), ["super_admin"]],
  ["savePriceRule", call(pricing.savePriceRule, {}), ["super_admin"]],
  ["setPriceRuleActive", call(pricing.setPriceRuleActive, BAD, true), ["super_admin"]],
  ["deletePriceRule", call(pricing.deletePriceRule, BAD), ["super_admin"]],
  ["createShow", call(shows.createShow, {}), ["manager", "super_admin"]],
  ["updateShow", call(shows.updateShow, {}), ["manager", "super_admin"]],
  ["cancelShow", call(shows.cancelShow, {}), ["manager", "super_admin"]],
  ["deleteShow", call(shows.deleteShow, { id: BAD }), ["manager", "super_admin"]],
  ["previewBulk", call(shows.previewBulk, {}), ["manager", "super_admin"]],
  ["createBulk", call(shows.createBulk, {}), ["manager", "super_admin"]],
  ["createStaff", call(staff.createStaff, {}), ["super_admin"]],
  ["updateStaff", call(staff.updateStaff, {}), ["super_admin"]],
  ["resetTwoStep", call(staff.resetTwoStep, ""), ["super_admin"]],
  ["setAiEnabled", call(bot.setAiEnabled, "x"), ["super_admin"]],
  ["reorderFaqs", call(bot.reorderFaqs, "x"), ["super_admin"]],
  ["activatePolicyVersion", call(policy.activatePolicyVersion, -1), ["super_admin"]],
  ["reorderOffers", call(offers.reorderOffers, "x"), ["manager", "super_admin"]],
  ["saveBrand", call(brand.saveBrand, {}), ["super_admin"]],
  ["saveNotices", call(notices.saveNotices, "x"), ["super_admin"]],
  ["saveCanned", call(canned.saveCanned, {}), ["manager", "super_admin"]],
  ["createExperiment", call(experiments.createExperiment, {}), ["super_admin"]],
  ["endExperiment", call(experiments.endExperiment, BAD, null), ["super_admin"]],
  ["resolveReport", call(reports.resolveReport, {}), ["box_office", "manager", "super_admin"]],
  ["setRequireTwoStep", call(security.setRequireTwoStep, "x"), ["super_admin"]],
  ["saveFraudLimits", call(security.saveFraudLimits, {}), ["super_admin"]],
  ["saveThresholds", call(security.saveThresholds, {}), ["super_admin"]],
  ["saveContact", call(security.saveContact, {}), ["super_admin"]],
  ["deleteContact", call(security.deleteContact, BAD), ["super_admin"]],
  ["sendReportNow", call(security.sendReportNow, "x"), ["manager", "super_admin"]],
];

let fx: Awaited<ReturnType<typeof resetFixtures>>;
let other: { cinema: string; screen: string; show: string; booking: string };

beforeAll(async () => {
  fx = await resetFixtures();
  await clearStaffUsers();
  const [cinema] = await db
    .insert(schema.cinemas)
    .values({ ...fx.cinema, id: undefined, slug: "other", shortCode: "OTH", name: "Other" })
    .returning();
  const [screen] = await db
    .insert(schema.screens)
    .values({ ...fx.screen, id: undefined, cinemaId: cinema.id })
    .returning();
  const [show] = await db
    .insert(schema.shows)
    .values({ ...fx.show, id: undefined, cinemaId: cinema.id, screenId: screen.id })
    .returning();
  const [booking] = await db
    .insert(schema.bookings)
    .values({
      code: "IVOTHER1",
      serial: "OTH-1",
      sessionId: "s",
      showId: show.id,
      status: "paid",
      channel: "web",
      seatCount: 1,
      totalPaise: 20000,
      contactName: "Other Customer",
      breakdown: { seats: [{ label: "A1" }] } as never,
    })
    .returning();
  other = { cinema: cinema.id, screen: screen.id, show: show.id, booking: booking.id };
});

describe("admin server actions re-check authorisation", () => {
  it("refuses every action without a staff session", async () => {
    await signInAs(null);
    for (const [name, run] of MATRIX)
      expect((await run()).error, name).toMatch(/session has ended/);
  });

  it("matches the permission matrix for every role", async () => {
    for (const role of ALL) {
      await signInAs(role, role === "manager" || role === "box_office" ? fx.cinema.id : null);
      for (const [name, run, allowed] of MATRIX) {
        const r = await run();
        expect(r.ok, `${role} ${name}`).toBe(false);
        if (allowed.includes(role)) expect(r.error, `${role} ${name}`).not.toMatch(/role can't/);
        else expect(r.error, `${role} ${name}`).toMatch(/role can't/);
      }
    }
  });
});

describe("cinema scoping (IDOR)", () => {
  it("keeps a manager and box office out of another cinema's data", async () => {
    const foreign = /another cinema/;
    await signInAs("box_office", fx.cinema.id);
    expect(
      (await bookings.cancelWithinPolicy({ bookingId: other.booking, reason: "probe" })).error,
    ).toMatch(foreign);
    await signInAs("manager", fx.cinema.id);
    expect(
      (await bookings.resendBookingTicket({ bookingId: other.booking, via: ["email"] })).error,
    ).toMatch(foreign);
    expect(
      (
        await bookings.manualRefund({
          bookingId: other.booking,
          amountRupees: 1,
          reason: "probe test",
        })
      ).error,
    ).toMatch(foreign);
    expect((await shows.deleteShow({ id: other.show })).error).toMatch(foreign);
    expect((await shows.cancelShow({ id: other.show, reason: "probe" })).error).toMatch(foreign);
    expect(
      (
        await shows.createShow({
          filmId: fx.film.id,
          screenId: other.screen,
          date: "2030-01-01",
          time: "10:00",
          language: "Hindi",
          format: "2d",
        })
      ).error,
    ).toMatch(foreign);
    expect(
      (
        await cinemas.saveScreen({
          id: other.screen,
          cinemaId: other.cinema,
          name: "x",
          number: 1,
          formats: ["2d"],
          isPremium: false,
          active: true,
        })
      ).error,
    ).toMatch(foreign);
    expect(
      (
        await cinemas.saveScreen({
          id: other.screen,
          cinemaId: fx.cinema.id,
          name: "x",
          number: 1,
          formats: ["2d"],
          isPremium: false,
          active: true,
        })
      ).ok,
    ).toBe(false);
    expect(
      (
        await cinemas.saveLayout({
          screenId: other.screen,
          expectedVersion: 1,
          layout: {
            version: 1,
            columns: 4,
            aisles: [],
            rows: [{ label: "A", category: "classic", seats: [{ n: 1, col: 0 }] }],
          },
        })
      ).error,
    ).toMatch(foreign);
    const after = await db.query.shows.findFirst({ where: (s, { eq }) => eq(s.id, other.show) });
    expect(after?.status).toBe("scheduled");
  });

  it("keeps a manager from archiving or editing a film that plays at other cinemas", async () => {
    await signInAs("manager", fx.cinema.id);
    expect((await films.removeFilm(fx.film.id)).error).toMatch(/other cinemas/);
    expect((await films.saveFilm({ id: fx.film.id })).ok).toBe(false);
    const film = await db.query.films.findFirst({ where: (f, { eq }) => eq(f.id, fx.film.id) });
    expect(film?.status).toBe("now_showing");
  });

  it("keeps a manager from editing or deleting a film with no shows at their cinema", async () => {
    const [film] = await db
      .insert(schema.films)
      .values({
        slug: `coming-soon-${Date.now()}`,
        title: "Coming Soon",
        tagline: "t",
        synopsis: { en: "s", hi: "s", gu: "s" },
        genres: ["Drama"],
        originalLanguage: "Hindi",
        runtimeMin: 120,
        certificate: "U",
        releaseDate: "2027-01-01",
        palette: { ground: "#000", ink: "#fff", accent: "#f00", motif: "circle" },
      })
      .returning();
    await signInAs("manager", fx.cinema.id);
    expect((await films.removeFilm(film.id)).error).toMatch(/super admin/);
    expect(
      await db.query.films.findFirst({ where: (f, { eq }) => eq(f.id, film.id) }),
    ).toBeTruthy();
    await signInAs("super_admin");
    expect((await films.removeFilm(film.id)).ok).toBe(true);
  });

  it("keeps a manager out of another cinema's coupon drafts and the shared canned replies", async () => {
    const [draft] = await db
      .insert(schema.brainDrafts)
      .values({
        kind: "coupon",
        key: `coupon-${Date.now()}`,
        source: "rules",
        payload: {
          showId: other.show,
          cinemaId: other.cinema,
          film: "Test Film",
          startsAt: new Date(Date.now() + 86400_000).toISOString(),
          percent: 20,
          code: `PROBE${Date.now() % 100000}`,
        },
      })
      .returning();
    await signInAs("manager", fx.cinema.id);
    expect((await learning.approveCoupon(draft.id)).error).toMatch(/another cinema/);
    expect((await learning.rejectDraft(draft.id, "coupon")).error).toMatch(/another cinema/);
    const after = await db.query.brainDrafts.findFirst({
      where: (d, { eq }) => eq(d.id, draft.id),
    });
    expect(after?.status).toBe("pending");
    expect((await canned.saveCanned({ en: [], hi: [], gu: [] })).error).toMatch(/head office/);
  });

  it("stops a manager from creating or promoting staff", async () => {
    const me = await signInAs("manager", fx.cinema.id);
    const r = await staff.updateStaff({
      userId: me!.id,
      name: "Me",
      role: "super_admin",
      cinemaId: null,
      active: true,
      password: "",
    });
    expect(r.error).toMatch(/role can't/);
    const c = await staff.createStaff({
      name: "Evil",
      email: "evil@staff.test",
      role: "super_admin",
      cinemaId: null,
      password: "0123456789",
    });
    expect(c.error).toMatch(/role can't/);
  });
});

describe("admin input bounds", () => {
  it("rejects oversized passwords and layout fields before doing any work", async () => {
    await signInAs("super_admin");
    const created = await staff.createStaff({
      name: "Long Password",
      email: "long@staff.test",
      role: "analyst",
      cinemaId: null,
      password: "x".repeat(100_000),
    });
    expect(created.error).toMatch(/at most 128/);
    const layout = await cinemas.saveLayout({
      screenId: fx.screen.id,
      expectedVersion: 1,
      layout: {
        version: 1,
        columns: 4,
        aisles: [],
        exits: [{ side: "left", afterRow: "A".repeat(500_000) }],
        rows: [{ label: "A", category: "classic", seats: [{ n: 1, col: 0 }] }],
      },
    });
    expect(layout.ok).toBe(false);
  });
});
