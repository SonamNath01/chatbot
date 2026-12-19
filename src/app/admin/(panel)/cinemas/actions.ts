"use server";
import { and, eq, gt, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema, type Tx } from "@/db";
import { ActionError, assertCinemaScope, catalogChanged, runAction } from "@/lib/admin/guard";
import { buildLayout, layoutCapacity, seatsFromLayout } from "@/lib/layouts";
import { audit } from "@/lib/staff";
import type { ScreenLayout } from "@/lib/types";

const text = (max: number) => z.string().trim().max(max);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, e.g. 09:30.");
const coord = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine(
      (v) => v !== "" && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max,
      "Enter a valid coordinate.",
    );
const FORMAT = z.enum(["2d", "3d", "vistara", "rumble", "laser"]);
const CATEGORY = z.enum(["classic", "prime", "recliner", "wheelchair", "companion"]);

const CinemaInput = z.object({
  id: z.uuid().optional(),
  name: text(80).min(2, "Name the cinema."),
  slug: text(80)
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Lowercase letters, numbers and dashes only."),
  cityId: z.uuid("Pick a city."),
  shortCode: text(3)
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Three letters, e.g. AMD."),
  address: text(240).min(5, "Add the street address."),
  lat: coord(-90, 90),
  lng: coord(-180, 180),
  phone: text(20).regex(/^\+?[0-9 -]{8,20}$/, "Enter a phone number."),
  openingHours: z.object({ open: hhmm, close: hhmm }),
  amenities: z.array(text(80).min(1)).max(20),
  accessibility: z.array(text(120).min(1)).max(20),
  parking: text(300),
  fnbNote: text(300),
  heroTone: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour."),
  active: z.boolean(),
});
export type CinemaInput = z.input<typeof CinemaInput>;

export async function saveCinema(input: CinemaInput) {
  return runAction("catalog.write", async (staff) => {
    const { id, ...v } = CinemaInput.parse(input);
    if (!id && staff.role !== "super_admin")
      throw new ActionError("Only a super admin can open a new cinema.");
    if (id) assertCinemaScope(staff, id);
    const before = id
      ? await db.query.cinemas.findFirst({ where: eq(schema.cinemas.id, id) })
      : null;
    if (id && !before) throw new ActionError("That cinema is gone.");
    const [row] = id
      ? await db.update(schema.cinemas).set(v).where(eq(schema.cinemas.id, id)).returning()
      : await db.insert(schema.cinemas).values(v).returning();
    await audit(staff, id ? "cinema.update" : "cinema.create", "cinema", row.id, before ?? null, v);
    catalogChanged();
    return { id: row.id };
  });
}

const ScreenInput = z.object({
  id: z.uuid().optional(),
  cinemaId: z.uuid(),
  name: text(40).min(1, "Name the screen."),
  number: z.number().int().min(1).max(30),
  formats: z.array(FORMAT).min(1, "Tick at least one format."),
  isPremium: z.boolean(),
  active: z.boolean(),
});
export type ScreenInput = z.input<typeof ScreenInput>;

const STARTER: ScreenLayout = buildLayout({
  seatsPerRow: 14,
  aislesAfter: [6],
  wheelchair: 1,
  blocks: [
    { rows: 7, category: "classic" },
    { rows: 3, category: "prime", gapBefore: 1 },
  ],
});

export async function saveScreen(input: ScreenInput) {
  return runAction("catalog.write", async (staff) => {
    const { id, ...v } = ScreenInput.parse(input);
    assertCinemaScope(staff, v.cinemaId);
    if (id) {
      const before = await db.query.screens.findFirst({ where: eq(schema.screens.id, id) });
      if (!before || before.cinemaId !== v.cinemaId) throw new ActionError("That screen is gone.");
      await db.update(schema.screens).set(v).where(eq(schema.screens.id, id));
      await audit(
        staff,
        "screen.update",
        "screen",
        id,
        {
          name: before.name,
          number: before.number,
          formats: before.formats,
          isPremium: before.isPremium,
          active: before.active,
        },
        v,
      );
      catalogChanged();
      return { id };
    }
    const newId = await db.transaction(async (tx) => {
      const [s] = await tx
        .insert(schema.screens)
        .values({ ...v, layout: STARTER, capacity: layoutCapacity(STARTER) })
        .returning();
      await syncSeats(tx, s.id, STARTER);
      return s.id;
    });
    await audit(staff, "screen.create", "screen", newId, null, {
      ...v,
      capacity: layoutCapacity(STARTER),
    });
    catalogChanged();
    return { id: newId };
  });
}

const LayoutInput = z
  .object({
    screenId: z.uuid(),
    expectedVersion: z.number().int(),
    layout: z.object({
      version: z.literal(1),
      columns: z.number().int().min(2).max(48),
      aisles: z.array(z.number().int().min(0)).max(12),
      exits: z
        .array(
          z.object({
            side: z.enum(["left", "right", "back"]),
            afterRow: z
              .string()
              .regex(/^[A-Z]{1,2}$/)
              .optional(),
          }),
        )
        .optional(),
      rows: z
        .array(
          z.object({
            label: z.string().regex(/^[A-Z]{1,2}$/),
            category: CATEGORY,
            gapBefore: z.number().int().min(0).max(3).optional(),
            seats: z
              .array(
                z.object({
                  n: z.number().int().min(1).max(60),
                  col: z.number().int().min(0),
                  category: CATEGORY.optional(),
                  pair: z.string().max(12).optional(),
                  blocked: z.boolean().optional(),
                }),
              )
              .max(48),
          }),
        )
        .min(1, "A screen needs at least one row.")
        .max(30),
    }),
  })
  .superRefine(({ layout }, ctx) => {
    if (new Set(layout.rows.map((r) => r.label)).size !== layout.rows.length)
      ctx.addIssue({ code: "custom", message: "Row letters must be unique." });
    for (const r of layout.rows) {
      const cols = r.seats.map((s) => s.col);
      if (
        cols.some((c) => c >= layout.columns || layout.aisles.includes(c)) ||
        new Set(cols).size !== cols.length
      )
        ctx.addIssue({
          code: "custom",
          message: `Row ${r.label} has seats outside the grid or in an aisle.`,
        });
      if (new Set(r.seats.map((s) => s.n)).size !== r.seats.length)
        ctx.addIssue({ code: "custom", message: `Row ${r.label} repeats a seat number.` });
    }
    if (!layoutCapacity(layout as ScreenLayout))
      ctx.addIssue({ code: "custom", message: "A screen needs at least one bookable seat." });
  });
export type LayoutInput = z.input<typeof LayoutInput>;

export async function saveLayout(input: LayoutInput) {
  return runAction("catalog.write", async (staff) => {
    const { screenId, expectedVersion, layout } = LayoutInput.parse(input);
    const screen = await db.query.screens.findFirst({ where: eq(schema.screens.id, screenId) });
    if (!screen) throw new ActionError("That screen is gone.");
    assertCinemaScope(staff, screen.cinemaId);
    if (screen.layoutVersion !== expectedVersion)
      throw new ActionError(
        "Someone else saved this layout a moment ago. Reload to see their version.",
      );
    const next = layout as ScreenLayout;
    const nextSeats = new Map(seatsFromLayout(next).map((s) => [s.label, s]));
    const booked = await db
      .selectDistinct({ label: schema.seats.label })
      .from(schema.bookingSeats)
      .innerJoin(schema.seats, eq(schema.seats.id, schema.bookingSeats.seatId))
      .innerJoin(schema.shows, eq(schema.shows.id, schema.bookingSeats.showId))
      .where(
        and(
          eq(schema.seats.screenId, screenId),
          isNull(schema.bookingSeats.releasedAt),
          gt(schema.shows.startsAt, new Date()),
        ),
      );
    const lost = booked
      .map((b) => b.label)
      .filter((l) => !nextSeats.get(l) || nextSeats.get(l)!.blocked);
    if (lost.length)
      throw new ActionError(
        `Seats ${lost.slice(0, 6).join(", ")}${lost.length > 6 ? ` and ${lost.length - 6} more` : ""} are booked for upcoming shows. Keep them in the layout or move those bookings first.`,
      );
    const capacity = layoutCapacity(next);
    const version = await db.transaction(async (tx) => {
      const [s] = await tx
        .update(schema.screens)
        .set({ layout: next, capacity, layoutVersion: screen.layoutVersion + 1 })
        .where(
          and(eq(schema.screens.id, screenId), eq(schema.screens.layoutVersion, expectedVersion)),
        )
        .returning({ v: schema.screens.layoutVersion });
      if (!s)
        throw new ActionError(
          "Someone else saved this layout a moment ago. Reload to see their version.",
        );
      await syncSeats(tx, screenId, next);
      return s.v;
    });
    await audit(
      staff,
      "screen.layout",
      "screen",
      screenId,
      { layoutVersion: screen.layoutVersion, capacity: screen.capacity, layout: screen.layout },
      { layoutVersion: version, capacity, layout: next },
    );
    catalogChanged();
    return { version, capacity };
  });
}

/** Mirrors a layout into `seats`: update by label, insert new, deactivate removed. Seats are never deleted (bookings point at them). */
async function syncSeats(tx: Tx, screenId: string, layout: ScreenLayout) {
  const want = seatsFromLayout(layout);
  const existing = await tx
    .select({ id: schema.seats.id, label: schema.seats.label })
    .from(schema.seats)
    .where(eq(schema.seats.screenId, screenId));
  const byLabel = new Map(existing.map((s) => [s.label, s.id]));
  const keep = new Set(want.map((s) => s.label));
  const fresh = want.filter((s) => !byLabel.has(s.label));
  for (const s of want.filter((s) => byLabel.has(s.label)))
    await tx
      .update(schema.seats)
      .set({ ...s, active: true })
      .where(eq(schema.seats.id, byLabel.get(s.label)!));
  if (fresh.length) await tx.insert(schema.seats).values(fresh.map((s) => ({ ...s, screenId })));
  const gone = existing.filter((s) => !keep.has(s.label)).map((s) => s.id);
  if (gone.length)
    await tx.update(schema.seats).set({ active: false }).where(inArray(schema.seats.id, gone));
}
