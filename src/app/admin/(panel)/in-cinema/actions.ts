"use server";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import type { Incident } from "@/components/site/extras";
import { NO_INCIDENT } from "@/components/site/extras";
import { ActionError, runAction, type ActionResult } from "@/lib/admin/guard";
import { getSetting, putSetting } from "@/lib/settings";
import { audit, type StaffContext } from "@/lib/staff";

const scoped = (staff: StaffContext, cinemaId: string) => {
  if (staff.role === "box_office" && staff.cinemaId && staff.cinemaId !== cinemaId)
    throw new ActionError("That request is for another cinema.");
};

const alertInput = z.object({ id: z.uuid(), status: z.enum(["acknowledged", "resolved"]) });

export async function updateCinemaAlert(_: ActionResult<void> | null, fd: FormData) {
  return runAction("checkin", async (staff) => {
    const { id, status } = alertInput.parse(Object.fromEntries(fd));
    const row = await db.query.cinemaAlerts.findFirst({ where: eq(schema.cinemaAlerts.id, id) });
    if (!row) throw new ActionError("Request not found.");
    scoped(staff, row.cinemaId);
    await db
      .update(schema.cinemaAlerts)
      .set({
        status,
        resolvedBy: staff.name,
        resolvedAt: status === "resolved" ? new Date() : null,
      })
      .where(eq(schema.cinemaAlerts.id, id));
    await audit(
      staff,
      `cinema_alert.${status}`,
      "site_cinema_alert",
      id,
      { status: row.status },
      { status },
    );
    revalidatePath("/admin/in-cinema");
  });
}

const lostInput = z.object({
  id: z.uuid(),
  status: z.enum(["reported", "searching", "found", "returned", "closed"]),
  note: z.string().trim().max(200).default(""),
});

export async function updateLostItem(_: ActionResult<void> | null, fd: FormData) {
  return runAction("checkin", async (staff) => {
    const { id, status, note } = lostInput.parse(Object.fromEntries(fd));
    const row = await db.query.lostItems.findFirst({ where: eq(schema.lostItems.id, id) });
    if (!row) throw new ActionError("Case not found.");
    scoped(staff, row.cinemaId);
    const step = { at: new Date().toISOString(), status, ...(note ? { note } : {}) };
    await db
      .update(schema.lostItems)
      .set({
        status,
        updatedAt: new Date(),
        timeline: sql`${schema.lostItems.timeline} || ${JSON.stringify([step])}::jsonb`,
      })
      .where(eq(schema.lostItems.id, id));
    await audit(staff, "lost_item.update", "site_lost_item", id, { status: row.status }, step);
    revalidatePath("/admin/in-cinema");
  });
}

const line = z.string().trim().max(300);
const incidentInput = z.object({
  active: z.boolean(),
  level: z.enum(["degraded", "down"]),
  parts: z.array(z.enum(["booking", "payments", "maxi"])),
  message: z.object({ en: line, hi: line, gu: line }),
});

export async function saveIncident(input: z.input<typeof incidentInput>) {
  return runAction("catalog.write", async (staff) => {
    const v = incidentInput.parse(input);
    if (v.active && !v.message.en)
      throw new ActionError("Write the English notice.", { "message.en": "Required" });
    const before = await getSetting<Incident>("site.incident", NO_INCIDENT);
    const next: Incident = {
      ...v,
      since: v.active ? (before.active ? before.since : new Date().toISOString()) : null,
    };
    await putSetting("site.incident", next, staff.userId);
    await audit(staff, "incident.update", "setting", "site.incident", before, next);
    revalidatePath("/admin/in-cinema/status");
  });
}
