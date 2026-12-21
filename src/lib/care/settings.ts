import "server-only";
import { getSetting } from "@/lib/settings";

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

/** Placeholders until the real officer is saved in Admin → Complaints → Officer. */
export const DEFAULT_OFFICER: GrievanceOfficer = {
  name: "Grievance Officer",
  designation: "Grievance Officer",
  email: "grievance@example.com",
  phone: "+91 79 4000 XXXX",
  address: "To be announced",
  hours: "Mon–Sat, 10 am – 6 pm",
};

export const DEFAULT_CONTACTS: CareContacts = {
  regionalHead: { name: "Regional Head, Gujarat", email: "regional@maxcinema.in", phone: "" },
  seniorManagement: { name: "Head of Operations", email: "ops-head@maxcinema.in", phone: "" },
  privacyOfficer: { name: "Data Protection Officer", email: "privacy@maxcinema.in", phone: "" },
  finance: "finance@maxcinema.in",
  foodTeam: "food@maxcinema.in",
};

/** Settings key `grievance.officer`: shown in chat, on the complaints and privacy pages and in the footer. */
export const getGrievanceOfficer = () => getSetting("grievance.officer", DEFAULT_OFFICER);
export const getCareContacts = () => getSetting("care.contacts", DEFAULT_CONTACTS);
