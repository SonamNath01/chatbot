import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { currentConsent, sessionSubject } from "@/lib/care/consent";
import { OPTIONAL_PURPOSES } from "@/lib/care/rules";
import careEn from "@/messages/care/en";

const last10 = (p: string | null | undefined) => (p ? p.replace(/\D/g, "").slice(-10) : "");

/** What an agent sees beside a chat: who this is, their bookings, language and what they agreed to. */
export async function getCustomerPanel(conversationId: string) {
  const conv = await db.query.conversations.findFirst({
    where: eq(schema.conversations.id, conversationId),
  });
  if (!conv) return null;
  const ctx = conv.context as { contact?: { name?: string; phone?: string; email?: string } };
  const phone =
    last10(ctx.contact?.phone) || (conv.channel === "whatsapp" ? last10(conv.externalId) : "");
  const email = ctx.contact?.email?.toLowerCase() ?? "";
  const user = conv.userId
    ? await db.query.user.findFirst({ where: eq(schema.user.id, conv.userId) })
    : null;
  const match = [
    sql`b.conversation_id = ${conv.id}`,
    conv.userId ? sql`b.user_id = ${conv.userId}` : null,
    conv.sessionId ? sql`b.session_id = ${conv.sessionId}` : null,
    phone ? sql`right(regexp_replace(b.contact_phone, '\\D', '', 'g'), 10) = ${phone}` : null,
    email ? sql`lower(b.contact_email) = ${email}` : null,
  ].filter(Boolean);
  const bookings = (await db.execute(sql`
    select b.id, b.code, b.status, b.total_paise as "totalPaise", b.seat_count as "seats", s.starts_at as "startsAt", f.title as film, c.name as cinema
    from bookings b join shows s on s.id = b.show_id join films f on f.id = s.film_id join cinemas c on c.id = s.cinema_id
    where b.status <> 'expired' and (${sql.join(match as never[], sql` or `)})
    order by b.created_at desc limit 8`)) as unknown as {
    id: string;
    code: string;
    status: string;
    totalPaise: number;
    seats: number;
    startsAt: string;
    film: string;
    cinema: string;
  }[];
  const [chats] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.conversations)
    .where(
      conv.userId
        ? eq(schema.conversations.userId, conv.userId)
        : conv.sessionId
          ? eq(schema.conversations.sessionId, conv.sessionId)
          : eq(schema.conversations.id, conv.id),
    );
  const consentSubject = phone
    ? `+91${phone}`
    : conv.sessionId
      ? sessionSubject(conv.sessionId)
      : null;
  const consent = consentSubject ? await currentConsent(consentSubject) : null;
  return {
    name: ctx.contact?.name ?? user?.name ?? null,
    phone: phone ? `••••••${phone.slice(-4)}` : null,
    email: email || null,
    language: conv.language,
    preferredLanguage: user?.preferredLanguage ?? null,
    channel: conv.channel,
    signedIn: !!user,
    chats: chats.n,
    bookings: bookings.map((b) => ({ ...b, startsAt: new Date(b.startsAt).toISOString() })),
    consent: OPTIONAL_PURPOSES.map((p) => ({
      purpose: careEn.purposes[p].title,
      given: consent?.[p] === true,
      note: consent?.[p] == null ? "No choice recorded" : consent[p] ? "Allowed" : "Withdrawn",
    })),
  };
}

export type CustomerPanel = NonNullable<Awaited<ReturnType<typeof getCustomerPanel>>>;
