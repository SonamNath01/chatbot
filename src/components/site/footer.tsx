import Link from "next/link";
import type { Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { ConsentPopup } from "@/components/care/consent-popup";
import { getCareMessages } from "@/messages/care";
import { cinemas } from "./data";
import { MotionToggle } from "./motion-toggle";
import { TmdbCredit } from "./tmdb-credit";
import { Wordmark } from "./wordmark";

const link = "hover:text-fg transition-colors";

export async function Footer({ locale, t }: { locale: Locale; t: SiteMessages }) {
  const [list, care] = await Promise.all([cinemas(), getCareMessages(locale)]);
  const cols = [
    {
      title: t.footer.explore,
      links: [
        { href: "/movies", label: t.nav.films },
        { href: "/cinemas", label: t.nav.cinemas },
        { href: "/offers", label: t.nav.offers },
      ],
    },
    {
      title: t.footer.visit,
      links: list.map((c) => ({
        href: `/cinemas/${c.slug}`,
        label: c.name.replace(/^Max Cinema /, ""),
      })),
    },
    {
      title: t.footer.support,
      links: [
        { href: "/bookings/lookup", label: t.footer.lookup },
        { href: "/bookings", label: t.nav.bookings },
        { href: "/help", label: t.nav.help },
        { href: "/complaints", label: care.footer.complaints },
        { href: "/track", label: care.footer.track },
        { href: "/ticket-check", label: care.footer.ticketCheck },
        { href: "/privacy", label: care.footer.privacy },
        { href: "/my-data", label: care.footer.myData },
        { href: "/safety", label: care.footer.safety },
      ],
    },
  ];
  return (
    <footer
      data-site-footer
      className="gutter text-fg-2 mt-[clamp(64px,8vw,120px)] pt-12 pb-36 text-[14.5px] shadow-[0_-1px_0_var(--color-line)]"
    >
      <div className="grid grid-cols-2 gap-8 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="col-span-2 md:col-span-1">
          <Link
            href={`/${locale}`}
            aria-label="Max Cinema, home"
            className="text-fg inline-flex rounded-[10px]"
          >
            <Wordmark />
          </Link>
          <p className="mt-3.5 max-w-[34ch]">{t.footer.line}</p>
        </div>
        {cols.map((c) => (
          <div key={c.title}>
            <h2 className="text-fg mb-3 text-[14.5px] font-[620]">{c.title}</h2>
            <ul className="grid gap-2">
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link href={`/${locale}${l.href}`} className={link}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="text-fg-3 mt-11 flex flex-col gap-4 pt-5 text-[13px] shadow-[0_-1px_0_var(--color-line)] md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-1.5">
          <span>{t.footer.rights}</span>
          <TmdbCredit />
        </div>
        <MotionToggle t={t.footer} />
        <ConsentPopup t={care.consent} purposes={care.purposes} locale={locale} />
      </div>
    </footer>
  );
}
