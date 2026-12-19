import "server-only";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";

export interface AccountSettings {
  club: {
    /** Points earned per ₹100 paid. */
    earnPer100: number;
    /** What one point is worth at checkout. */
    pointValuePaise: number;
    birthdayPoints: number;
    /** Each side of a referral gets a coupon worth this much. */
    referralRewardPaise: number;
  };
  pass: {
    pricePaise: number;
    filmsPerMonth: number;
    memberPercent: number;
    capPaise: number;
  };
  /** Google review link per cinema slug; `default` covers the rest. */
  reviewUrls: Record<string, string>;
  /** The verified Max Cinema WhatsApp number, digits only with country code. */
  whatsappNumber: string;
}

export const DEFAULT_ACCOUNT_SETTINGS: AccountSettings = {
  club: { earnPer100: 5, pointValuePaise: 100, birthdayPoints: 150, referralRewardPaise: 10000 },
  pass: { pricePaise: 49900, filmsPerMonth: 4, memberPercent: 20, capPaise: 20000 },
  reviewUrls: { default: "https://g.page/r/maxcinema/review" },
  whatsappNumber: "917940000000",
};

export async function getAccountSettings(): Promise<AccountSettings> {
  const row = await db.query.settings.findFirst({ where: eq(schema.settings.key, "account") });
  const v = (row?.value ?? {}) as Partial<AccountSettings>;
  const d = DEFAULT_ACCOUNT_SETTINGS;
  return {
    club: { ...d.club, ...v.club },
    pass: { ...d.pass, ...v.pass },
    reviewUrls: { ...d.reviewUrls, ...v.reviewUrls },
    whatsappNumber: v.whatsappNumber ?? d.whatsappNumber,
  };
}

export const reviewUrlFor = (s: AccountSettings, cinemaSlug: string) =>
  s.reviewUrls[cinemaSlug] ?? s.reviewUrls.default;
