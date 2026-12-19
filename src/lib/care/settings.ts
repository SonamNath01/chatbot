import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export interface GrievanceOfficer {
  name: string;
  designation: string;
  email: string;
  phone: string;
  address: string;
  hours: string;
}

export interface CareContacts {
  regionalHead: { name: string; email: string; phone: string };
  seniorManagement: { name: string; email: string; phone: string };
  privacyOfficer: { name: string; email: string; phone: string };
  finance: string;
  foodTeam: string;
}

export const DEFAULT_OFFICER: GrievanceOfficer = {
  name: "Meera Trivedi",
  designation: "Grievance Officer",
  email: "grievance@maxcinema.in",
  phone: "+91 79 4000 1915",
  address: "Max Cinema, 4th floor, Riverfront House, Ashram Road, Ahmedabad 380009",
  hours: "Mon–Sat, 10 am – 6 pm",
};

export const DEFAULT_CONTACTS: CareContacts = {
  regionalHead: { name: "Regional Head, Gujarat", email: "regional@maxcinema.in", phone: "" },
  seniorManagement: { name: "Head of Operations", email: "ops-head@maxcinema.in", phone: "" },
  privacyOfficer: { name: "Data Protection Officer", email: "privacy@maxcinema.in", phone: "" },
  finance: "finance@maxcinema.in",
  foodTeam: "food@maxcinema.in",
};

async function read<T extends object>(key: string, fallback: T): Promise<T> {
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, key) });
  return row ? { ...fallback, ...(row.value as object) } : fallback;
}

/** Settings key `grievance.officer`: shown in chat, on the complaints and privacy pages and in the footer. */
export const getGrievanceOfficer = () => read("grievance.officer", DEFAULT_OFFICER);
export const getCareContacts = () => read("care.contacts", DEFAULT_CONTACTS);
