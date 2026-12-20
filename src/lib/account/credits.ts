import "server-only";
import type { CreditContext } from "@/lib/booking/credits";
import { rateLimit } from "@/lib/http";
import { isLocale } from "@/lib/i18n";
import { getAccountMessages } from "@/messages/account";
import { maskGiftCode, normaliseGiftCode } from "./codes";
import { getAccountSettings } from "./config";
import { balance, passFilmsLeft, type CreditLine } from "./ledger";
import { getProfile } from "./profile";
import { currentPhone } from "./session";

/** The gateway needs at least ₹1, so credits always leave that much to pay. */
export const MIN_PAY_PAISE = 100;

async function verifiedPhone(phone: string | null) {
  if (!phone) return null;
  return (await currentPhone().catch(() => null)) === phone ? phone : null;
}

/**
 * Max Pass member price, gift card, Max Club points and wallet, in that order.
 * Points, wallet and Pass need the number to be signed in on this browser; a gift card only needs its code.
 */
export async function accountCredits(ctx: CreditContext): Promise<CreditLine[]> {
  const s = await getAccountSettings();
  const lang = ctx.language?.slice(0, 2);
  const label = (await getAccountMessages(isLocale(lang) ? lang : "en")).redeem.labels;
  const phone = await verifiedPhone(ctx.phone);
  let room = ctx.totalPaise - MIN_PAY_PAISE;
  const out: CreditLine[] = [];
  const add = (kind: string, label: string, paise: number) => {
    const p = Math.max(0, Math.min(paise, room));
    if (p <= 0) return;
    out.push({ kind, label, paise: p });
    room -= p;
  };

  if (phone) {
    const profile = await getProfile(phone);
    if (
      profile?.pass &&
      profile.pass.status !== "expired" &&
      new Date(profile.pass.renewsAt) > new Date() &&
      (await passFilmsLeft(phone, s)) > 0
    )
      add(
        "pass",
        `${label.pass} (${s.pass.memberPercent}%)`,
        Math.min(s.pass.capPaise, Math.round((ctx.totalPaise * s.pass.memberPercent) / 100)),
      );
  }
  const code = normaliseGiftCode(ctx.redeem?.giftCard);
  if (ctx.redeem?.giftCard) {
    await rateLimit("gift-redeem", 20, 600);
    if (code)
      add(
        "gift_card",
        `${label.gift_card} ${maskGiftCode(code)}`,
        await balance("gift_card", code),
      );
  }
  if (phone && ctx.redeem?.points) {
    const have = await balance("points", phone);
    const n = Math.min(ctx.redeem.points, have, Math.floor(room / s.club.pointValuePaise));
    if (n > 0) add("points", `${label.points} (${n})`, n * s.club.pointValuePaise);
  }
  if (phone && ctx.redeem?.wallet) add("wallet", label.wallet, await balance("wallet", phone));
  return out;
}
