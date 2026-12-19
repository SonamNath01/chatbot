import {
  DEFAULT_TAX_RATES,
  HOLD_MINUTES,
  MAX_SEATS_PER_BOOKING,
  type DealRules,
  type TaxRates,
} from "./pricing";

/** Everything the booking engine reads from the `booking` settings row. Admins edit it as JSON. */
export interface BookingSettings extends DealRules {
  holdMinutes: number;
  maxSeatsPerBooking: number;
  limits: {
    holdsPerHourPerIp: number;
    holdsPerHourPerSession: number;
    bookingsPerHourPerMobile: number;
    couponUsesPerMobilePer30Days: number;
  };
  otpRequired: boolean;
  taxes: TaxRates;
  payAtCounter: { enabled: boolean; holdMinutes: number; cutoffMinutes: number };
  split: { enabled: boolean; holdMinutes: number; maxShares: number };
  /** Ads and trailers before the film starts; used to work out the interval. */
  preShowMinutes: number;
  /** Interval snack orders close this many minutes before the interval. */
  intervalOrderCutoffMinutes: number;
  upi: { vpa: string; payee: string };
  invoice: {
    legalName: string;
    gstin: string;
    address: string;
    sacTickets: string;
    sacFee: string;
    sacFnb: string;
  };
  salesEmail: string;
}

export const DEFAULT_BOOKING_SETTINGS: BookingSettings = {
  holdMinutes: HOLD_MINUTES,
  maxSeatsPerBooking: MAX_SEATS_PER_BOOKING,
  limits: {
    holdsPerHourPerIp: 300,
    holdsPerHourPerSession: 120,
    bookingsPerHourPerMobile: 6,
    couponUsesPerMobilePer30Days: 6,
  },
  otpRequired: true,
  taxes: DEFAULT_TAX_RATES,
  lastMinute: { enabled: false, minutesBefore: 120, percent: 20 },
  quietShow: { enabled: false, withinHours: 36, maxOccupancy: 0.2, percent: 10 },
  payAtCounter: { enabled: true, holdMinutes: 30, cutoffMinutes: 60 },
  split: { enabled: true, holdMinutes: 30, maxShares: 10 },
  preShowMinutes: 15,
  intervalOrderCutoffMinutes: 10,
  upi: { vpa: "maxcinema@icici", payee: "Max Cinema" },
  invoice: {
    legalName: "Max Cinema Private Limited",
    gstin: "24AAKCM4821F1Z6",
    address: "Ahmedabad, Gujarat",
    sacTickets: "999614",
    sacFee: "998599",
    sacFnb: "996331",
  },
  salesEmail: "sales@maxcinema.in",
};

/** Shallow-merges a stored value onto the defaults, one level deep for nested groups. */
export function mergeBookingSettings(
  stored: Partial<BookingSettings> | null | undefined,
): BookingSettings {
  const out = { ...DEFAULT_BOOKING_SETTINGS } as Record<string, unknown>;
  for (const [k, v] of Object.entries(stored ?? {})) {
    const d = out[k];
    out[k] = d && typeof d === "object" && v && typeof v === "object" ? { ...d, ...v } : v;
  }
  return out as unknown as BookingSettings;
}

/** When the film breaks for the interval: ads, then half the running time. */
export const intervalAt = (startsAt: Date | string, runtimeMin: number, preShowMinutes = 15) =>
  new Date(new Date(startsAt).getTime() + (preShowMinutes + Math.floor(runtimeMin / 2)) * 60_000);
