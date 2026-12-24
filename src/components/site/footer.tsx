import Link from "next/link";
import { fmt, type Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { ConsentPopup } from "@/components/care/consent-popup";
import { getCareMessages } from "@/messages/care";
import { cinemas } from "./data";
import { DisplayToggles } from "./display";
import { trustSettings } from "./extras";
import { Grievance } from "./grievance";
import { Icon } from "./icons";
import { MotionToggle } from "./motion-toggle";
import { TmdbCredit } from "./tmdb-credit";
import { Wordmark } from "./wordmark";

export async function Footer({ locale, t }: { locale: Locale; t: SiteMessages }) {
  const [list, { officer, official }, care] = await Promise.all([
    cinemas(),
    trustSettings(),
    getCareMessages(locale),
  ]);
  const x = t.more;
  const wa = official.whatsapp.replace(/\D/g, "");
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
        { href: "/lost-found", label: x.nav.lost },
        { href: "/status", label: x.nav.status },
      ],
    },
    {
      title: x.nav.more,
      links: [
        { href: "/calendar", label: x.nav.calendar },
        { href: "/festivals", label: x.nav.festivals },
        { href: "/events", label: x.nav.events },
        { href: "/private-screenings", label: x.nav.private },
        { href: "/family", label: x.nav.family },
        { href: "/how-maxi-works", label: x.nav.howMaxi },
        { href: "/trust", label: x.nav.trust },
      ],
    },
  ];
  return (
    <footer
      data-site-footer
      className="gutter text-fg-2 bg-bg relative pt-[clamp(80px,10vw,160px)] pb-36 text-[15px]"
    >
      <div className="mx-auto max-w-[920px]">
        {cols.map((c) => (
          <div
            key={c.title}
            className="mb-9 grid grid-cols-[minmax(84px,1fr)_1.45fr] gap-x-6 md:grid-cols-2 md:gap-x-9"
          >
            <h2 className="text-fg-2 pt-1 text-right text-[15px] leading-[1.7] font-[480] md:text-[17px]">
              {c.title}
            </h2>
            <ul>
              {c.links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={`/${locale}${l.href}`}
                    className="text-fg hover:text-amber inline-flex min-h-[34px] items-center text-[17px] leading-snug font-[620] transition-colors max-md:min-h-11 md:text-[19px]"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="mt-20 flex flex-col items-center text-center">
          <Link
            href={`/${locale}`}
            aria-label="Max Cinema, home"
            className="text-fg inline-flex rounded-[10px]"
          >
            <Wordmark className="text-[clamp(30px,5vw,60px)]" />
          </Link>
          <p className="mt-5 max-w-[44ch] text-[16px]">{t.footer.line}</p>
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-fg/8 hover:bg-fg/14 text-fg mt-7 inline-flex h-12 items-center gap-2 rounded-full px-5 text-[15px] font-[600] transition-[background-color,transform] active:scale-95"
          >
            <Icon name="chat" className="size-[18px]" />
            <span>{fmt(x.footer.whatsapp, { n: official.whatsapp })}</span>
            {official.verified && <Icon name="check" className="text-sage size-4" />}
          </a>
          <p className="mt-4 max-w-[52ch] text-[14px]">
            {fmt(x.footer.officialOnly, { domain: official.domain })}
          </p>
        </div>
      </div>
      <div className="mt-20 grid gap-8 text-[13.5px] md:grid-cols-[1fr_auto] md:items-start">
        <Grievance officer={officer} t={x.grievance} className="max-w-xl" />
        <div className="flex flex-col gap-3 md:items-end">
          <DisplayToggles t={x.footer} />
          <MotionToggle t={t.footer} />
        </div>
      </div>
      <div className="text-fg-3 mt-10 flex flex-col gap-4 text-[13px] md:flex-row md:items-end md:justify-between">
        <div className="flex flex-col gap-1.5">
          <span>{t.footer.rights}</span>
          <TmdbCredit />
        </div>
        <p className="max-w-[60ch]">{x.grievance.outside}</p>
        <ConsentPopup t={care.consent} purposes={care.purposes} locale={locale} />
      </div>
    </footer>
  );
}
