import "server-only";
import { randomInt } from "node:crypto";
import { and, desc, eq, gte, inArray, isNull, lt, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { normalisePhone } from "@/lib/booking/checkout";
import { goodwillRefund } from "@/lib/booking/refunds";
import { COMPLAINT, move } from "@/lib/states";
import { hmac, safeEqual } from "@/lib/booking/tickets";
import { detectLanguage, localeOf } from "@/lib/bot/language";
import { fmt, type Locale } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import type { StaffContext } from "@/lib/staff";
import { fmtIST } from "@/lib/time";
import type { Language } from "@/lib/types";
import { getCareMessages } from "@/messages/care";
import type { ComplaintResolution } from "@/db/tables/care";
import { blindIndex } from "@/lib/fieldcrypt";
import { sendEmail, sendWhatsApp } from "./notify";
import { openContact, sealContact } from "./pii";
import {
  escalationLevel,
  LEVELS,
  newRef,
  routeFor,
  slaFor,
  timeliness,
  type Category,
} from "./rules";
import { getCareContacts, getGrievanceOfficer } from "./settings";
import { putEvidence } from "./storage";
import { translate } from "./translate";

export type Complaint = typeof schema.complaints.$inferSelect;

export const complaintToken = (ref: string) => hmac(`complaint.${ref}`).slice(0, 22);
export const checkComplaintToken = (ref: string, token: string | null | undefined) =>
  !!token && safeEqual(complaintToken(ref), token);

const appUrl = () =>
  (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
export const trackLink = (c: Pick<Complaint, "ref" | "language">) =>
  `${appUrl()}/${localeOf(c.language as Language)}/track?ref=${c.ref}&t=${complaintToken(c.ref)}`;
const day = (d: Date) => fmtIST(d, "d MMM yyyy");

export async function addEvent(
  complaintId: string,
  e: {
    kind: string;
    actor: string;
    body?: string;
    original?: string | null;
    customer?: boolean;
    meta?: Record<string, unknown>;
  },
) {
  await db.insert(schema.complaintEvents).values({ complaintId, ...e });
}

/** Sends one message on WhatsApp and email, then records how each went (dev sink shows "log"). */
async function tellCustomer(c: Complaint, subject: string, body: string) {
  if (c.anonymous) return;
  const to = openContact(c);
  const [whatsapp, email] = await Promise.all([
    sendWhatsApp(to.phone, body, c.language as Language),
    sendEmail(to.email, subject, body),
  ]);
  await addEvent(c.id, { kind: "notified", actor: "system", body, meta: { whatsapp, email } });
}

async function teamEmails(c: Pick<Complaint, "team" | "cinemaId">) {
  const k = await getCareContacts();
  if (c.team === "finance") return [k.finance];
  if (c.team === "food_team") return [k.foodTeam];
  if (c.team === "privacy_officer") return [k.privacyOfficer.email];
  if (c.team === "senior_management") return [k.seniorManagement.email];
  const managers = await db
    .select({ email: schema.user.email })
    .from(schema.staff)
    .innerJoin(schema.user, eq(schema.user.id, schema.staff.userId))
    .where(
      and(
        eq(schema.staff.role, "manager"),
        eq(schema.staff.active, true),
        c.cinemaId ? eq(schema.staff.cinemaId, c.cinemaId) : undefined,
      ),
    );
  return managers.map((m) => m.email);
}

async function tellStaff(c: Complaint, to: string[], subject: string) {
  const body = `${subject}\n${c.translation ?? c.description}\n${appUrl()}/admin/complaints/${c.id}`;
  const results = await Promise.all(to.filter(Boolean).map((e) => sendEmail(e, subject, body)));
  await addEvent(c.id, {
    kind: "routed",
    actor: "system",
    body: subject,
    meta: { to: to.length, via: results },
  });
}

export interface NewComplaint {
  category: Category;
  description: string;
  channel: Complaint["channel"];
  pageLocale?: Locale;
  bookingCode?: string | null;
  cinemaId?: string | null;
  name?: string | null;
  phone?: string | null;
  email?: string | null;
  anonymous?: boolean;
  conversationId?: string | null;
  sessionId?: string | null;
  externalRef?: string | null;
  files?: { bytes: Uint8Array; mime: string }[];
  now?: Date;
}

export function pickLanguage(text: string, pageLocale?: Locale): Language {
  const g = detectLanguage(text);
  if (g.script === "gujarati" || g.script === "devanagari" || g.script === "mixed")
    return g.language;
  if (g.confidence < 0.5 && pageLocale) return pageLocale;
  return g.language;
}

export async function createComplaint(input: NewComplaint) {
  const now = input.now ?? new Date();
  const anonymous = !!input.anonymous && input.category === "safety";
  const phone = anonymous ? null : normalisePhone(input.phone);
  const email = anonymous ? null : input.email?.trim().toLowerCase() || null;
  let bookingId: string | null = null;
  let cinemaId = input.cinemaId ?? null;
  if (input.bookingCode && (phone || email)) {
    const code = input.bookingCode.trim().toUpperCase().replace(/\s+/g, "");
    const b = await db.query.bookings.findFirst({
      where: and(
        eq(schema.bookings.code, code),
        phone ? eq(schema.bookings.contactPhone, phone) : eq(schema.bookings.contactEmail, email!),
      ),
    });
    if (b) {
      bookingId = b.id;
      const show = await db.query.shows.findFirst({ where: eq(schema.shows.id, b.showId) });
      cinemaId = show?.cinemaId ?? cinemaId;
    }
  }
  const language = pickLanguage(input.description, input.pageLocale);
  const translation =
    language === "hi" || language === "gu" ? await translate(input.description, "en") : null;
  const team = routeFor(input.category);
  const [c] = await db
    .insert(schema.complaints)
    .values({
      ref: newRef("MC", now, () => randomInt(1 << 30) / (1 << 30)),
      category: input.category,
      description: input.description.trim(),
      language,
      translation,
      channel: input.channel,
      team,
      level: escalationLevel(
        { category: input.category, createdAt: now, acknowledgedAt: null, resolvedAt: null },
        now,
      ),
      cinemaId,
      bookingId,
      conversationId: anonymous ? null : (input.conversationId ?? null),
      sessionId: anonymous ? null : (input.sessionId ?? null),
      name: anonymous ? null : input.name?.trim() || null,
      ...sealContact(phone, email),
      anonymous,
      externalRef: input.externalRef ?? null,
      ...slaFor(input.category, now),
      createdAt: now,
    })
    .returning();
  if (input.files?.length) {
    const evidence = [];
    for (const f of input.files)
      evidence.push({
        key: await putEvidence(c.id, f.bytes, f.mime),
        mime: f.mime,
        size: f.bytes.byteLength,
      });
    await db.update(schema.complaints).set({ evidence }).where(eq(schema.complaints.id, c.id));
    c.evidence = evidence;
  }
  await addEvent(c.id, {
    kind: "created",
    actor: "customer",
    customer: true,
    meta: { channel: input.channel },
  });
  const m = await getCareMessages(localeOf(language));
  await tellCustomer(
    c,
    fmt(m.notify.createdSubject, { ref: c.ref }),
    fmt(m.notify.created, {
      ref: c.ref,
      category: m.categories[input.category].toLowerCase(),
      link: trackLink(c),
    }),
  );
  await tellStaff(c, await teamEmails(c), `New ${input.category} complaint ${c.ref}`);
  return { complaint: c, token: complaintToken(c.ref) };
}

/** Customers prove ownership with the link token, or with the mobile or email they used. */
export async function findComplaintForCustomer(
  ref: string,
  proof: { token?: string | null; contact?: string | null },
) {
  const c = await db.query.complaints.findFirst({ where: eq(schema.complaints.ref, ref) });
  if (!c) return null;
  if (checkComplaintToken(ref, proof.token)) return c;
  const contact = proof.contact?.trim() ?? "";
  if (!contact || c.anonymous) return null;
  const phone = normalisePhone(contact);
  if (phone && c.phoneHash === blindIndex(phone)) return c;
  if (contact.includes("@") && c.emailHash === blindIndex(contact.toLowerCase())) return c;
  return null;
}

export async function customerView(c: Complaint) {
  const events = await db
    .select()
    .from(schema.complaintEvents)
    .where(
      and(eq(schema.complaintEvents.complaintId, c.id), eq(schema.complaintEvents.customer, true)),
    )
    .orderBy(schema.complaintEvents.createdAt);
  return {
    ref: c.ref,
    token: complaintToken(c.ref),
    category: c.category as Category,
    status: c.status,
    anonymous: c.anonymous,
    createdAt: c.createdAt.toISOString(),
    ackDueAt: c.ackDueAt.toISOString(),
    acknowledgedAt: c.acknowledgedAt?.toISOString() ?? null,
    expectedBy: c.resolveDueAt.toISOString(),
    resolvedAt: c.resolvedAt?.toISOString() ?? null,
    canGiveFeedback: c.status === "resolved",
    events: events.map((e) => ({ kind: e.kind, body: e.body, at: e.createdAt.toISOString() })),
  };
}
export type ComplaintView = Awaited<ReturnType<typeof customerView>>;

export async function giveFeedback(c: Complaint, resolved: boolean) {
  if (c.status !== "resolved") return c;
  const m = await getCareMessages(localeOf(c.language as Language));
  const [next] = await move(
    db,
    schema.complaints,
    COMPLAINT,
    eq(schema.complaints.id, c.id),
    resolved ? "closed" : "reopened",
    resolved
      ? { satisfied: true }
      : {
          satisfied: false,
          resolvedAt: null,
          resolution: null,
          reopenCount: c.reopenCount + 1,
          level: Math.max(c.level, 1),
        },
  );
  if (!next) return c;
  await addEvent(c.id, {
    kind: resolved ? "feedback" : "reopened",
    actor: "customer",
    customer: true,
    body: resolved ? m.track.yes : m.track.no,
  });
  if (!resolved) {
    await tellCustomer(
      next,
      fmt(m.notify.reopenedSubject, { ref: c.ref }),
      fmt(m.notify.reopened, { ref: c.ref }),
    );
    const k = await getCareContacts();
    await tellStaff(
      next,
      [...(await teamEmails(next)), k.regionalHead.email],
      `Complaint ${c.ref} reopened by the customer`,
    );
  }
  return next;
}

/* ---------- Staff side ---------- */

/** Safety reports go to senior management only; managers and box office see their own cinema. */
export function staffCanSee(staff: StaffContext, c: Pick<Complaint, "category" | "cinemaId">) {
  if (c.category === "safety") return staff.role === "super_admin";
  if (staff.role === "super_admin" || staff.role === "analyst") return true;
  return !staff.cinemaId || !c.cinemaId || c.cinemaId === staff.cinemaId;
}

export async function acknowledge(c: Complaint, staff: StaffContext) {
  if (c.acknowledgedAt) return c;
  const [next] = await db
    .update(schema.complaints)
    .set({
      acknowledgedAt: new Date(),
      status: sql`case when ${schema.complaints.status} = 'open' then 'acknowledged' else ${schema.complaints.status} end`,
    })
    .where(and(eq(schema.complaints.id, c.id), isNull(schema.complaints.acknowledgedAt)))
    .returning();
  if (!next) return c;
  await addEvent(c.id, { kind: "acknowledged", actor: staff.name, customer: true });
  const m = await getCareMessages(localeOf(c.language as Language));
  await tellCustomer(
    next,
    fmt(m.notify.ackSubject, { ref: c.ref }),
    fmt(m.notify.ack, {
      ref: c.ref,
      name: staff.name.split(" ")[0],
      date: day(c.resolveTargetAt < c.resolveDueAt ? c.resolveTargetAt : c.resolveDueAt),
    }),
  );
  return next;
}

/** Staff write in any language; the customer gets it in theirs (or as written when the AI is off). */
export async function reply(c: Complaint, staff: StaffContext, message: string) {
  if (!c.acknowledgedAt) c = await acknowledge(c, staff);
  const locale = localeOf(c.language as Language);
  const translated = locale === "en" ? null : await translate(message, locale);
  const body = translated ?? message;
  await addEvent(c.id, {
    kind: "reply",
    actor: staff.name,
    customer: true,
    body,
    original: translated ? message : null,
  });
  const m = await getCareMessages(locale);
  await tellCustomer(
    c,
    fmt(m.notify.replySubject, { ref: c.ref }),
    fmt(m.notify.reply, { ref: c.ref, message: body }),
  );
}

export async function addNote(c: Complaint, staff: StaffContext, note: string) {
  await addEvent(c.id, { kind: "note", actor: staff.name, body: note });
}

export async function proposeResolution(
  c: Complaint,
  staff: StaffContext,
  r: { kind: ComplaintResolution["kind"]; note: string; amountPaise?: number },
) {
  const resolution: ComplaintResolution = {
    ...r,
    proposedBy: staff.name,
    proposedAt: new Date().toISOString(),
  };
  const [saved] = await db
    .update(schema.complaints)
    .set({ resolution })
    .where(and(eq(schema.complaints.id, c.id), inArray(schema.complaints.status, [...OPEN])))
    .returning();
  if (!saved) throw new Error("This complaint is already resolved.");
  await addEvent(c.id, {
    kind: "resolution_proposed",
    actor: staff.name,
    body: r.note,
    meta: { kind: r.kind, amountPaise: r.amountPaise },
  });
}

async function goodwillCoupon(amountPaise: number, ref: string) {
  const code = `SORRY${ref.slice(-6)}`;
  const amount = formatINR(amountPaise);
  const now = new Date();
  await db.insert(schema.offers).values({
    code,
    kind: "promo",
    title: {
      en: `${amount} off, with our apologies`,
      hi: `${amount} की छूट, हमारी माफ़ी के साथ`,
      gu: `${amount}ની છૂટ, અમારી માફી સાથે`,
    },
    description: {
      en: `Goodwill coupon for complaint ${ref}.`,
      hi: `शिकायत ${ref} के लिए कूपन।`,
      gu: `ફરિયાદ ${ref} માટે કૂપન.`,
    },
    benefit: { type: "flat", amountPaise, appliesTo: "total" },
    eligibility: {},
    validFrom: now,
    validTo: new Date(now.getTime() + 90 * 86400_000),
    usageLimit: 1,
    perUserLimit: 1,
    active: true,
  });
  return code;
}

/** A manager approves the proposed resolution; refunds and coupons are carried out here. */
export async function approveResolution(c: Complaint, staff: StaffContext) {
  const r = c.resolution;
  if (!r) throw new Error("Propose a resolution first.");
  if (r.approvedAt) return c;
  if (r.kind === "refund") {
    if (!c.bookingId)
      throw new Error("This complaint isn't linked to a booking. Refund it from Bookings.");
    if (!r.amountPaise) throw new Error("Set the refund amount.");
  }
  if (r.kind === "coupon" && !r.amountPaise) throw new Error("Set the coupon value.");
  const approved = { ...r, approvedBy: staff.name, approvedAt: new Date().toISOString() };
  const [claimed] = await move(
    db,
    schema.complaints,
    COMPLAINT,
    and(
      eq(schema.complaints.id, c.id),
      sql`${schema.complaints.resolution}->>'approvedAt' is null`,
    ),
    "resolved",
    {
      resolution: approved,
      resolvedAt: new Date(),
      acknowledgedAt: c.acknowledgedAt ?? new Date(),
    },
  );
  if (!claimed) return c;
  let couponCode: string | undefined;
  try {
    if (r.kind === "refund")
      await goodwillRefund(c.bookingId!, r.amountPaise!, `staff:${staff.userId}`);
    if (r.kind === "coupon") couponCode = await goodwillCoupon(r.amountPaise!, c.ref);
  } catch (e) {
    await db
      .update(schema.complaints)
      .set({ resolution: r, status: c.status, resolvedAt: c.resolvedAt })
      .where(eq(schema.complaints.id, c.id));
    throw e;
  }
  const [next] = couponCode
    ? await db
        .update(schema.complaints)
        .set({ resolution: { ...approved, couponCode } })
        .where(eq(schema.complaints.id, c.id))
        .returning()
    : [claimed];
  const m = await getCareMessages(localeOf(c.language as Language));
  const amount = r.amountPaise ? formatINR(r.amountPaise) : "";
  const text = [fmt(m.notify.resolutions[r.kind], { amount, code: couponCode ?? "" }), r.note]
    .filter(Boolean)
    .join(" ");
  await addEvent(c.id, {
    kind: "resolved",
    actor: staff.name,
    customer: true,
    body: text,
    meta: { kind: r.kind, approvedBy: staff.name },
  });
  await tellCustomer(
    next,
    fmt(m.notify.resolvedSubject, { ref: c.ref }),
    fmt(m.notify.resolved, { ref: c.ref, resolution: text, link: trackLink(c) }),
  );
  return next;
}

/* ---------- Escalation (cron) ---------- */

const OPEN = ["open", "acknowledged", "reopened"] as const;

export async function runEscalation(now = new Date()) {
  const open = await db
    .select()
    .from(schema.complaints)
    .where(inArray(schema.complaints.status, [...OPEN]));
  const [k, officer] = await Promise.all([getCareContacts(), getGrievanceOfficer()]);
  const escalated: string[] = [];
  for (const c of open) {
    const level = Math.max(
      escalationLevel(
        {
          category: c.category as Category,
          createdAt: c.createdAt,
          acknowledgedAt: c.acknowledgedAt,
          resolvedAt: c.resolvedAt,
        },
        now,
      ),
      c.reopenCount ? 1 : 0,
    );
    if (level <= c.level) continue;
    await db.update(schema.complaints).set({ level }).where(eq(schema.complaints.id, c.id));
    await addEvent(c.id, {
      kind: "escalated",
      actor: "system",
      body: LEVELS[level],
      meta: { from: c.level, to: level },
    });
    await tellStaff(
      c,
      [level === 2 ? officer.email : k.regionalHead.email],
      `Escalated to ${LEVELS[level].replace("_", " ")}: ${c.ref}`,
    );
    escalated.push(c.ref);
  }
  return { checked: open.length, escalated };
}

/* ---------- Desk and report ---------- */

/** Complaints raised since `from` (and before `to`), plus older ones still open when there is no `to`. */
export async function deskRows(staff: StaffContext, from: Date, to?: Date) {
  // ponytail: summaries are computed in JS over at most 2000 rows; move to SQL aggregates if volume grows
  const rows = await db
    .select({ c: schema.complaints, cinema: schema.cinemas.name })
    .from(schema.complaints)
    .leftJoin(schema.cinemas, eq(schema.cinemas.id, schema.complaints.cinemaId))
    .where(
      and(
        gte(schema.complaints.createdAt, from),
        to ? lt(schema.complaints.createdAt, to) : undefined,
      ),
    )
    .orderBy(desc(schema.complaints.createdAt))
    .limit(2000);
  const openOlder = to
    ? []
    : await db
        .select({ c: schema.complaints, cinema: schema.cinemas.name })
        .from(schema.complaints)
        .leftJoin(schema.cinemas, eq(schema.cinemas.id, schema.complaints.cinemaId))
        .where(
          and(lt(schema.complaints.createdAt, from), inArray(schema.complaints.status, [...OPEN])),
        );
  return [...rows, ...openOlder]
    .filter((r) => staffCanSee(staff, r.c))
    .map((r) => ({
      ...r.c,
      cinema: r.cinema,
      timeliness: timeliness({
        category: r.c.category as Category,
        createdAt: r.c.createdAt,
        acknowledgedAt: r.c.acknowledgedAt,
        resolvedAt: r.c.resolvedAt,
      }),
    }));
}
export type DeskRow = Awaited<ReturnType<typeof deskRows>>[number];

/** Pure summary over desk rows: open, overdue, breached and on-time %. */
export function summarise(
  rows: Pick<DeskRow, "status" | "timeliness" | "resolvedAt" | "category" | "cinema">[],
) {
  const open = rows.filter((r) => (OPEN as readonly string[]).includes(r.status));
  const done = rows.filter((r) => r.resolvedAt);
  const onTime = done.filter((r) => r.timeliness === "on_track").length;
  const group = (key: "category" | "cinema") => {
    const map = new Map<string, { open: number; overdue: number; total: number }>();
    for (const r of rows) {
      const k = r[key] ?? "—";
      const g = map.get(k) ?? { open: 0, overdue: 0, total: 0 };
      g.total++;
      if ((OPEN as readonly string[]).includes(r.status)) g.open++;
      if ((OPEN as readonly string[]).includes(r.status) && r.timeliness !== "on_track")
        g.overdue++;
      map.set(k, g);
    }
    return [...map.entries()]
      .map(([name, v]) => ({ name, ...v }))
      .sort((a, b) => b.total - a.total);
  };
  return {
    total: rows.length,
    open: open.length,
    overdue: open.filter((r) => r.timeliness === "overdue").length,
    breached: open.filter((r) => r.timeliness === "breached").length,
    resolved: done.length,
    onTimePct: done.length ? Math.round((onTime / done.length) * 100) : null,
    byCategory: group("category"),
    byCinema: group("cinema"),
  };
}

export function monthReport(rows: DeskRow[]) {
  const hours = (a: Date, b: Date | null) => (b ? (b.getTime() - a.getTime()) / 3600_000 : null);
  const resolveHours = rows
    .map((r) => hours(r.createdAt, r.resolvedAt))
    .filter((h): h is number => h != null)
    .sort((a, b) => a - b);
  const ackHours = rows
    .map((r) => hours(r.createdAt, r.acknowledgedAt))
    .filter((h): h is number => h != null)
    .sort((a, b) => a - b);
  const median = (a: number[]) => (a.length ? a[Math.floor((a.length - 1) / 2)] : null);
  return {
    ...summarise(rows),
    medianResolveHours: median(resolveHours),
    medianAckHours: median(ackHours),
    reopened: rows.filter((r) => r.reopenCount > 0).length,
    ackBreaches: rows.filter(
      (r) => (r.acknowledgedAt ?? new Date()).getTime() > r.ackDueAt.getTime(),
    ).length,
    csv: rows.map((r) => ({
      ref: r.ref,
      created: r.createdAt,
      category: r.category,
      cinema: r.cinema ?? "",
      channel: r.channel,
      status: r.status,
      team: r.team,
      escalation: LEVELS[r.level],
      ack_hours: hours(r.createdAt, r.acknowledgedAt)?.toFixed(1) ?? "",
      resolve_hours: hours(r.createdAt, r.resolvedAt)?.toFixed(1) ?? "",
      timeliness: r.timeliness,
      resolution: r.resolution?.kind ?? "",
      reopened: r.reopenCount,
      satisfied: r.satisfied ?? "",
    })),
  };
}
