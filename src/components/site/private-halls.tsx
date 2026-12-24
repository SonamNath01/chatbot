"use client";
import type { Locale } from "@/lib/i18n";
import { CinemaHalls, type Hall } from "./cinema-halls";

/** Halls you can take over. Standing in one also picks its cinema in the enquiry form below. */
export function PrivateHalls({
  halls,
  locale,
  children,
}: {
  halls: (Hall & { cinemaId: string })[];
  locale: Locale;
  children: React.ReactNode;
}) {
  const pick = (id: string) => {
    const select = document.querySelector<HTMLSelectElement>("#enquiry select");
    const cinema = halls.find((h) => h.id === id)?.cinemaId;
    if (!select || !cinema) return;
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(
      select,
      cinema,
    );
    select.dispatchEvent(new Event("change", { bubbles: true }));
  };
  return (
    <CinemaHalls halls={halls} locale={locale} onHall={pick}>
      {children}
    </CinemaHalls>
  );
}
