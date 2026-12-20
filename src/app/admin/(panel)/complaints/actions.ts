"use server";
import { eq } from "drizzle-orm";
import { updateTag } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { ActionError, runAction } from "@/lib/admin/guard";
import {
  acknowledge,
  addNote,
  approveResolution,
  proposeResolution,
  reply,
  staffCanSee,
} from "@/lib/care/complaints";
import { updateRightsRequest } from "@/lib/care/privacy";
import { getCareContacts, getGrievanceOfficer } from "@/lib/care/settings";
import { putSetting } from "@/lib/settings";
import { audit, type StaffContext } from "@/lib/staff";

const Id = z.uuid();

async function load(staff: StaffContext, id: string) {
  const c = await db.query.complaints.findFirst({ where: eq(schema.complaints.id, Id.parse(id)) });
  if (!c || !staffCanSee(staff, c)) throw new ActionError("That complaint isn't on your desk.");
  return c;
}

/** Library errors are plain `Error`s with customer-safe messages; show them instead of a generic failure. */
async function friendly<T>(p: Promise<T>) {
  try {
    return await p;
  } catch (e) {
    if (e instanceof Error && e.constructor === Error) throw new ActionError(e.message);
    throw e;
  }
}

export async function acknowledgeComplaint(id: string) {
  return runAction("inbox", async (staff) => {
    const c = await load(staff, id);
    await acknowledge(c, staff);
    await audit(staff, "complaint.acknowledge", "complaint", c.id);
  });
}

const Text = z.string().trim().min(2, "Write a message.").max(4000);

export async function replyToComplaint(id: string, message: string) {
  return runAction("inbox", async (staff) => {
    const c = await load(staff, id);
    const body = Text.parse(message);
    await reply(c, staff, body);
    await audit(staff, "complaint.reply", "complaint", c.id, null, { length: body.length });
  });
}

export async function noteOnComplaint(id: string, note: string) {
  return runAction("inbox", async (staff) => {
    const c = await load(staff, id);
    await addNote(c, staff, Text.parse(note));
    await audit(staff, "complaint.note", "complaint", c.id);
  });
}

const Proposal = z
  .object({
    kind: z.enum(["refund", "rebooking", "coupon", "apology"]),
    note: z.string().trim().max(1000),
    amountRupees: z.coerce.number().min(0).max(100000).optional(),
  })
  .refine((p) => !["refund", "coupon"].includes(p.kind) || (p.amountRupees ?? 0) > 0, {
    path: ["amountRupees"],
    message: "Set an amount.",
  });

export async function proposeComplaintResolution(id: string, input: z.input<typeof Proposal>) {
  return runAction("inbox", async (staff) => {
    const c = await load(staff, id);
    if (c.resolution?.approvedAt) throw new ActionError("This one is already resolved.");
    const p = Proposal.parse(input);
    const amountPaise = p.amountRupees ? Math.round(p.amountRupees * 100) : undefined;
    await proposeResolution(c, staff, { kind: p.kind, note: p.note, amountPaise });
    await audit(staff, "complaint.propose", "complaint", c.id, c.resolution, {
      kind: p.kind,
      amountPaise,
    });
  });
}

export async function approveComplaintResolution(id: string) {
  return runAction("bookings.refund_override", async (staff) => {
    const c = await load(staff, id);
    const next = await friendly(approveResolution(c, staff));
    await audit(staff, "complaint.approve", "complaint", c.id, c.resolution, next.resolution);
  });
}

const line = z.string().trim().max(200);
const Person = z.object({ name: line, email: z.email().or(z.literal("")), phone: line });
const OfficerForm = z.object({
  officer: z.object({
    name: line.min(2, "Name the officer."),
    designation: line.min(2, "Add a designation."),
    email: z.email("Add a working email."),
    phone: line.min(8, "Add a phone number."),
    address: z.string().trim().min(8, "Add a postal address.").max(400),
    hours: line,
  }),
  contacts: z.object({
    regionalHead: Person,
    seniorManagement: Person,
    privacyOfficer: Person,
    finance: z.email("Add the finance team's email."),
    foodTeam: z.email("Add the food team's email."),
  }),
});

export async function saveCareSettings(input: z.input<typeof OfficerForm>) {
  return runAction("policy.write", async (staff) => {
    const next = OfficerForm.parse(input);
    const before = { officer: await getGrievanceOfficer(), contacts: await getCareContacts() };
    await putSetting("grievance.officer", next.officer, staff.userId);
    await putSetting("care.contacts", next.contacts, staff.userId);
    await audit(staff, "care.settings", "setting", "grievance.officer", before, next);
    updateTag("care-settings");
    updateTag("settings");
  });
}

const RightsUpdate = z.object({
  status: z.enum(["open", "in_progress", "done", "rejected"]),
  response: z.string().trim().max(2000),
});

export async function updatePrivacyRequest(id: string, input: z.input<typeof RightsUpdate>) {
  return runAction("audit.read", async (staff) => {
    const next = RightsUpdate.parse(input);
    if (next.status === "rejected" && next.response.length < 10)
      throw new ActionError("Say why it's declined.", { response: "Say why it's declined." });
    const r = await updateRightsRequest(Id.parse(id), staff.name, next);
    if (!r) throw new ActionError("That request no longer exists.");
    await audit(staff, "privacy.request_update", "rights_request", r.id, null, {
      status: next.status,
    });
  });
}
