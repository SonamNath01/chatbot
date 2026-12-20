import "server-only";
import { accountCredits } from "@/lib/account/credits";

/** What the customer asked to redeem at checkout. */
export interface Redeem {
  giftCard?: string;
  points?: number;
  wallet?: boolean;
}

export interface CreditContext {
  userId: string | null;
  phone: string | null;
  email: string | null;
  /** Order total before any credit. Credits beyond it are trimmed. */
  totalPaise: number;
  redeem?: Redeem;
  language?: string;
}

/**
 * Hook for the account stream: points, gift-card and wallet redemptions taken off an order.
 * Each returned line shows in the price summary and reduces the total.
 */
export async function creditsFor(
  ctx: CreditContext,
): Promise<{ kind: string; label: string; paise: number }[]> {
  return accountCredits(ctx);
}
