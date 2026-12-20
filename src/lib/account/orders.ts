import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { createOrder, gatewayName } from "@/lib/booking/gateway";
import { refundStrayCapture } from "@/lib/booking/refunds";
import { ACCOUNT_ORDER, move } from "@/lib/states";
import { formatINR } from "@/lib/money";
import { fmtIST } from "@/lib/time";
import { appUrl } from "@/lib/whatsapp/outbound";
import { cta } from "@/lib/whatsapp/payloads";
import { fill, notifyCopy } from "@/lib/notify/copy";
import { mailHtml } from "@/lib/notify/account";
import { notify, template } from "@/lib/notify/send";
import { maskGiftCode } from "./codes";
import { getAccountSettings } from "./config";
import { addEntry } from "./ledger";
import { decryptField, encryptField, encryptMaybe } from "@/lib/fieldcrypt";
import { ensureProfile, getProfile, pkey, randomCode, updateProfile } from "./profile";

export const newGiftCode = () => {
  const r = randomCode(12);
  return `MAXG-${r.slice(0, 4)}-${r.slice(4, 8)}-${r.slice(8)}`;
};

export interface GiftPayload {
  amountPaise: number;
  toPhone?: string | null;
  toEmail?: string | null;
  toName?: string | null;
  fromName?: string | null;
  message?: string | null;
  language: "en" | "hi" | "gu";
}

/** Opens a gateway order for a gift card or a month of Max Pass. */
export async function startOrder(
  phone: string,
  kind: "gift_card" | "pass",
  payload: Record<string, unknown>,
) {
  const amountPaise =
    kind === "pass"
      ? (await getAccountSettings()).pass.pricePaise
      : (payload as unknown as GiftPayload).amountPaise;
  const order = await createOrder({
    amountPaise,
    receipt: `${kind}-${Date.now()}`,
    notes: { kind },
  });
  await db.insert(schema.accountOrders).values({
    kind,
    phoneKey: pkey(phone),
    phoneEnc: encryptField(phone),
    amountPaise,
    provider: order.provider,
    providerOrderId: order.id,
    payload,
  });
  return {
    orderId: order.id,
    provider: gatewayName(),
    amountPaise,
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID || undefined,
  };
}

/** Marks the order paid exactly once and hands out what was bought. A capture after a failed attempt still counts. */
export async function completeOrder(orderId: string, paymentId: string) {
  const [o] = await move(
    db,
    schema.accountOrders,
    ACCOUNT_ORDER,
    eq(schema.accountOrders.providerOrderId, orderId),
    "paid",
    { providerPaymentId: paymentId, paidAt: new Date() },
  );
  if (!o) {
    const existing = await db.query.accountOrders.findFirst({
      where: eq(schema.accountOrders.providerOrderId, orderId),
    });
    if (!existing) return null;
    if (existing.providerPaymentId !== paymentId)
      await refundStrayCapture({
        providerPaymentId: paymentId,
        providerOrderId: orderId,
        source: "account_order",
        amountPaise: existing.amountPaise,
      });
    return { kind: existing.kind, already: true as const };
  }
  if (o.kind === "gift_card") return { kind: o.kind, code: await issueGiftCard(o) };
  await activatePass(decryptField(o.phoneEnc));
  return { kind: o.kind };
}

export async function failOrder(orderId: string, phoneKey?: string) {
  await move(
    db,
    schema.accountOrders,
    ACCOUNT_ORDER,
    and(
      eq(schema.accountOrders.providerOrderId, orderId),
      eq(schema.accountOrders.status, "created"),
      phoneKey ? eq(schema.accountOrders.phoneKey, phoneKey) : undefined,
    ),
    "failed",
  );
}

async function issueGiftCard(o: typeof schema.accountOrders.$inferSelect) {
  const p = o.payload as unknown as GiftPayload;
  const code = newGiftCode();
  await db.insert(schema.giftCards).values({
    code,
    amountPaise: o.amountPaise,
    buyerKey: o.phoneKey,
    toPhoneEnc: encryptMaybe(p.toPhone),
    toName: p.toName ?? null,
    message: p.message ?? null,
    orderId: o.id,
  });
  await addEntry({
    kind: "gift_card",
    ref: code,
    delta: o.amountPaise,
    reason: "issue",
    key: `gc-issue:${code}`,
  });
  const l = p.language;
  const t = notifyCopy(l);
  const amount = formatINR(o.amountPaise, { whole: true });
  const body = fill(t.giftReceived, {
    from: p.fromName || "A friend",
    amount,
    code,
    message: p.message ? `“${p.message}” ` : "",
  });
  const url = `${appUrl()}/${l}/gift-cards?code=${encodeURIComponent(code)}`;
  if (p.toPhone || p.toEmail)
    await notify({
      key: `gift:${code}`,
      kind: "gift_card",
      language: l,
      phone: p.toPhone,
      email: p.toEmail,
      wa: [cta({ body, text: t.bookNow, url })],
      template: template(
        "maxcinema_gift_card",
        l,
        [p.fromName || "A friend", amount, code],
        url.replace(`${appUrl()}/`, ""),
      ),
      sms: body,
      mail: {
        subject: t.giftSubject,
        html: mailHtml(t.giftSubject, body, { text: t.bookNow, url }),
      },
    });
  await notify({
    key: `gift-bought:${code}`,
    kind: "gift_card_bought",
    language: l,
    phone: decryptField(o.phoneEnc),
    wa: [
      cta({
        body: fill(t.giftBought, { amount, to: p.toName || maskGiftCode(code), code }),
        text: t.myMax,
        url: `${appUrl()}/${l}/me`,
      }),
    ],
    sms: fill(t.giftBought, { amount, to: p.toName || "them", code }),
  });
  return code;
}

/** A month of member prices. No recurring mandate: the customer renews by paying again. */
export async function activatePass(phone: string, now = new Date()) {
  const profile = await ensureProfile(phone);
  const s = await getAccountSettings();
  const current =
    profile.pass && new Date(profile.pass.renewsAt) > now ? new Date(profile.pass.renewsAt) : now;
  const renewsAt = new Date(current.getTime() + 30 * 86400_000);
  await updateProfile(phone, {
    pass: {
      status: "active",
      plan: "monthly",
      startedAt: profile.pass?.status === "active" ? profile.pass.startedAt : now.toISOString(),
      renewsAt: renewsAt.toISOString(),
      cancelledAt: null,
    },
  });
  const l = profile.language;
  const t = notifyCopy(l);
  const body = fill(t.passActive, {
    date: fmtIST(renewsAt, "d MMM yyyy"),
    films: s.pass.filmsPerMonth,
  });
  await notify({
    key: `pass:${phone}:${renewsAt.toISOString().slice(0, 10)}`,
    kind: "pass",
    language: l,
    phone,
    wa: [cta({ body, text: t.myMax, url: `${appUrl()}/${l}/me` })],
    sms: body,
  });
}

/** Stops the Pass from being renewed; member prices last until the paid month ends. */
export async function cancelPass(phone: string) {
  const p = await getProfile(phone);
  if (!p?.pass || p.pass.status !== "active") return null;
  return updateProfile(phone, {
    pass: { ...p.pass, status: "cancelled", cancelledAt: new Date().toISOString() },
  });
}
