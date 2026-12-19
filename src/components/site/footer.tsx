import Link from "next/link";
import { fmt, type Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { cinemas } from "./data";
import { MotionToggle } from "./motion-toggle";
import { Perforation } from "./perforation";
import { Wordmark } from "./wordmark";

export async function Footer({ locale, t }: { locale: Locale; t: SiteMessages }) {
  const list = await cinemas();
  const explore = [
    { href: "/movies", label: t.nav.films },
    { href: "/cinemas", label: t.nav.cinemas },
    { href: "/offers", label: t.nav.offers },
    { href: "/help", label: t.nav.help },
  ];
  return (
    <footer className="bg-paper-2 text-ink mt-32" data-site-footer>
      <Perforation className="text-paper" />
      <div className="mx-auto max-w-[1440px] px-5 pt-14 pb-10 md:px-10 xl:px-16">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Wordmark className="text-[56px] md:text-[72px]" />
            <p className="text-ink-2 mt-5 max-w-sm">{t.footer.line}</p>
          </div>
          <div className="lg:col-span-5">
            <h2 className="micro text-ink-3">{t.footer.visit}</h2>
            <ul className="mt-4 grid gap-x-8 gap-y-6 sm:grid-cols-2">
              {list.map((c) => (
                <li key={c.id}>
                  <Link href={`/${locale}/cinemas/${c.slug}`} className="group block">
                    <span className="flex items-baseline gap-2">
                      <span className="micro text-exit">{c.shortCode}</span>
                      <span className="font-medium underline decoration-transparent decoration-1 underline-offset-4 transition-colors group-hover:decoration-current">
                        {c.city.name[locale]}
                      </span>
                    </span>
                    <span className="text-ink-3 mt-1 block text-sm">{c.address}</span>
                    <span className="text-ink-3 tabular mt-1 block font-mono text-[12px]">
                      {fmt(t.footer.open, c.openingHours)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div className="grid grid-cols-2 gap-8 lg:col-span-3">
            <div>
              <h2 className="micro text-ink-3">{t.footer.explore}</h2>
              <ul className="mt-4 space-y-2.5">
                {explore.map((l) => (
                  <li key={l.href}>
                    <Link
                      href={`/${locale}${l.href}`}
                      className="underline decoration-transparent decoration-1 underline-offset-4 transition-colors hover:decoration-current"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h2 className="micro text-ink-3">{t.footer.support}</h2>
              <ul className="mt-4 space-y-2.5">
                <li>
                  <Link
                    href={`/${locale}/bookings/lookup`}
                    className="underline decoration-transparent decoration-1 underline-offset-4 transition-colors hover:decoration-current"
                  >
                    {t.footer.lookup}
                  </Link>
                </li>
                <li>
                  <Link
                    href={`/${locale}/bookings`}
                    className="underline decoration-transparent decoration-1 underline-offset-4 transition-colors hover:decoration-current"
                  >
                    {t.nav.bookings}
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="border-rule mt-16 flex flex-col gap-4 border-t pt-6 md:flex-row md:items-center md:justify-between">
          <p className="text-ink-3 max-w-2xl text-sm">{t.footer.fictional}</p>
          <div className="flex items-center gap-6">
            <MotionToggle t={t.footer} />
            <span className="micro text-ink-3">{t.footer.rights}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
