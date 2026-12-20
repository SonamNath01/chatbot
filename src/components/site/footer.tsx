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

const link = "hover:text-fg transition-colors";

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
      className="gutter text-fg-2 mt-[clamp(64px,8vw,120px)] pt-12 pb-36 text-[14.5px] shadow-[0_-1px_0_var(--color-line)]"
    >
      <div className="grid grid-cols-2 gap-8 md:grid-cols-4 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div className="col-span-2 md:col-span-4 lg:col-span-1">
          <Link
            href={`/${locale}`}
            aria-label="Max Cinema, home"
            className="text-fg inline-flex rounded-[10px]"
          >
            <Wordmark />
          </Link>
          <p className="mt-3.5 max-w-[34ch]">{t.footer.line}</p>
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-fg/8 hover:bg-fg/14 text-fg mt-5 inline-flex h-10 items-center gap-2 rounded-full px-4 text-[14px] font-[600] transition-[background-color,transform] active:scale-95"
          >
            <Icon name="chat" className="size-4" />
            <span>{fmt(x.footer.whatsapp, { n: official.whatsapp })}</span>
            {official.verified && <Icon name="check" className="text-sage size-4" />}
          </a>
          <p className="mt-3 max-w-[40ch] text-[13.5px]">
            {fmt(x.footer.officialOnly, { domain: official.domain })}
          </p>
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
      <div className="mt-11 grid gap-6 pt-6 text-[13.5px] shadow-[0_-1px_0_var(--color-line)] md:grid-cols-[1fr_auto] md:items-start">
        <Grievance officer={officer} t={x.grievance} className="max-w-xl" />
        <div className="flex flex-col gap-3 md:items-end">
          <DisplayToggles t={x.footer} />
          <MotionToggle t={t.footer} />
        </div>
      </div>
      <div className="text-fg-3 mt-8 flex flex-col gap-4 pt-5 text-[13px] shadow-[0_-1px_0_var(--color-line)] md:flex-row md:items-center md:justify-between">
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
