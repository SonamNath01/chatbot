import type { Metadata } from "next";
import { SeatPicker } from "@/components/booking/seat-picker";
import { getBookingMessages } from "@/messages/booking";
import { loadShow } from "./show";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/book/[showId]">): Promise<Metadata> {
  const { locale, showId } = await params;
  const { show } = await loadShow(locale, showId);
  return { title: `${show.film.title} · ${show.cinema.name}`, robots: { index: false } };
}

export default async function SeatsPage({ params }: PageProps<"/[locale]/book/[showId]">) {
  const { locale: l, showId } = await params;
  const { locale, show } = await loadShow(l, showId);
  const t = await getBookingMessages(locale);
  return <SeatPicker show={show} locale={locale} t={t} />;
}
