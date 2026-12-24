import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache, Suspense } from "react";
import { Maxi } from "@/components/chat/mascot";
import { Piece } from "@/components/chat/piece";
import { AskButton } from "@/components/site/ask-button";
import { trustSettings } from "@/components/site/extras";
import { Grievance } from "@/components/site/grievance";
import { Container, Page } from "@/components/site/page";
import { Skeleton } from "@/components/ui";
import { maskPII } from "@/lib/ai/pii";
import { buildBreakdown } from "@/lib/booking/pricing";
import { getBookingSettings } from "@/lib/booking/settings";
import { groupShowtimes } from "@/lib/bot/tools";
import {
  getShowtimes,
  listCinemas,
  listFilms,
  toCardCinema,
  toCardFilm,
  toCardShow,
} from "@/lib/catalog";
import { isLocale, type Locale } from "@/lib/i18n";
import { getChatMessages } from "@/messages/chat";
import { getSiteMessages } from "@/messages/site";

const PRIVACY: Record<Locale, { typed: string; reads: string; text: string }> = {
  en: {
    typed: "You type",
    reads: "The AI reads",
    text: "Send the ticket to 98250 12345 or me@example.com",
  },
  hi: {
    typed: "आप लिखते हैं",
    reads: "AI को दिखता है",
    text: "टिकट 98250 12345 या me@example.com पर भेजो",
  },
  gu: {
    typed: "તમે લખો છો",
    reads: "AI ને દેખાય છે",
    text: "ટિકિટ 98250 12345 કે me@example.com પર મોકલો",
  },
};

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/how-maxi-works">): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = await getSiteMessages(locale);
  return { title: t.more.howMaxi.title, description: t.more.howMaxi.lead };
}

/** The film with the most shows left at one cinema, so the pieces below are real. */
const busiest = cache(async () => {
  await connection();
  const [shows, cinemas, films] = await Promise.all([
    getShowtimes({ days: 2 }),
    listCinemas(),
    listFilms(),
  ]);
  const key = (s: (typeof shows)[number]) => `${s.filmId}|${s.cinemaId}|${s.dateKey}`;
  const best = Object.values(Object.groupBy(shows, key)).sort((a, b) => b!.length - a!.length)[0];
  const film = films.find((f) => f.id === best?.[0].filmId);
  const cinema = cinemas.find((c) => c.id === best?.[0].cinemaId);
  return best && film && cinema ? { shows: best, film, cinema } : null;
});

async function order(locale: Locale) {
  const now = await busiest();
  if (!now) return null;
  const show = toCardShow(now.shows.at(-1)!, now.cinema.name);
  const { taxes } = await getBookingSettings();
  const breakdown = buildBreakdown(
    {
      seats: ["E5", "E6"].map((label) => ({
        seatId: label,
        label,
        category: "classic",
        pricePaise: show.minPricePaise,
      })),
      fnb: [],
      discountPaise: 0,
      offer: null,
    },
    taxes,
  );
  return { film: toCardFilm(now.film), cinema: toCardCinema(now.cinema, locale), show, breakdown };
}

async function Shows({ locale }: { locale: Locale }) {
  const [t, now] = await Promise.all([getChatMessages(locale), busiest()]);
  if (!now) return null;
  const card = groupShowtimes(now.shows, [now.cinema], toCardFilm(now.film), locale);
  return <Piece t={t} locale={locale} asks={[now.film.title]} cards={[card]} />;
}

async function Order({ locale }: { locale: Locale }) {
  const [t, o] = await Promise.all([getChatMessages(locale), order(locale)]);
  if (!o) return null;
  return (
    <Piece
      t={t}
      locale={locale}
      still
      cards={[
        {
          kind: "order_summary",
          bookingId: "",
          film: o.film,
          show: o.show,
          cinema: o.cinema,
          seats: o.breakdown.seats.map((s) => s.label),
          breakdown: o.breakdown,
          holdExpiresAt: null,
        },
        { kind: "confirm", action: "pay", bookingId: "", prompt: "" },
      ]}
    />
  );
}

async function Pay({ locale }: { locale: Locale }) {
  const [t, o] = await Promise.all([getChatMessages(locale), order(locale)]);
  if (!o) return null;
  return (
    <Piece
      t={t}
      locale={locale}
      still
      cards={[
        {
          kind: "payment",
          bookingId: "",
          amountPaise: o.breakdown.totalPaise,
          orderId: "",
          provider: "razorpay",
          keyId: "example",
        },
      ]}
    />
  );
}

async function Privacy({ locale }: { locale: Locale }) {
  const [t, p] = [await getChatMessages(locale), PRIVACY[locale]];
  return (
    <div className="grid gap-7">
      {[
        [p.typed, p.text],
        [p.reads, maskPII().mask(p.text)],
      ].map(([label, text]) => (
        <div key={label}>
          <p className="text-fg-2 mb-2 text-[15px]">{label}</p>
          <Piece t={t} locale={locale} asks={[text]} />
        </div>
      ))}
    </div>
  );
}

const PIECES = [Shows, Order, Privacy, Pay];

export default async function HowMaxiWorks({ params }: PageProps<"/[locale]/how-maxi-works">) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const [t, { officer }] = await Promise.all([getSiteMessages(locale), trustSettings()]);
  const m = t.more.howMaxi;
  return (
    <Page>
      <Container className="relative isolate overflow-hidden">
        <div
          aria-hidden
          className="absolute top-[-280px] right-[-200px] -z-10 size-[900px] bg-[radial-gradient(closest-side,rgb(243_182_91/0.2),transparent)]"
        />
        <header className="flex items-center justify-between gap-8 pt-14 pb-16 md:pt-24 md:pb-28">
          <div>
            <h1 className="font-display text-display-l unsqueeze">{m.title}</h1>
            <p className="text-fg-2 mt-5 max-w-[46ch] text-[clamp(17px,1.3vw,21px)] leading-relaxed">
              {m.lead}
            </p>
          </div>
          <div className="shrink-0 max-md:hidden">
            <Maxi mood="wave" className="h-auto w-[clamp(180px,22vw,360px)]" />
          </div>
        </header>
        {m.sections.map((s, i) => {
          const Art = PIECES[i];
          return (
            <section
              key={s.title}
              aria-labelledby={`s${i}`}
              className="border-line grid items-start gap-x-[8vw] gap-y-8 border-t py-14 md:grid-cols-[1fr_minmax(0,460px)] md:py-24"
            >
              <div className="md:sticky md:top-28">
                <h2 id={`s${i}`} className="h2">
                  {s.title}
                </h2>
                <ul className="mt-6 grid max-w-[54ch] gap-4 text-[clamp(16px,1.2vw,19px)] leading-relaxed">
                  {s.body.map((b) => (
                    <li key={b} className="text-fg-2 first:text-fg">
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
              {Art ? (
                <Suspense fallback={<Skeleton className="h-[320px] w-full rounded-[4px]" />}>
                  <Art locale={locale} />
                </Suspense>
              ) : null}
            </section>
          );
        })}
        <section
          aria-labelledby="contact"
          className="border-line grid gap-x-[8vw] gap-y-10 border-t py-14 md:grid-cols-[1fr_minmax(0,460px)] md:py-24"
        >
          <div>
            <h2 id="contact" className="h2">
              {m.contact}
            </h2>
            <p className="text-fg-2 mt-4 max-w-lg text-[clamp(16px,1.2vw,19px)] leading-relaxed">
              {m.contactBody}
            </p>
            <AskButton className="bg-fg text-bg mt-7 inline-flex min-h-14 items-center gap-3 rounded-full ps-3 pe-7 text-[17px] font-[640] transition-transform hover:bg-white active:scale-[0.97]">
              <Maxi size={36} />
              {m.openChat}
            </AskButton>
          </div>
          <Grievance officer={officer} t={t.more.grievance} className="text-fg-2 text-[16px]" />
        </section>
      </Container>
    </Page>
  );
}
