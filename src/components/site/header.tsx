"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { LOCALE_COOKIE, LOCALES, type Locale } from "@/lib/i18n/config";
import { ease, spring } from "@/lib/motion";
import type { SiteMessages } from "@/messages/site";
import { setCity, useCity } from "./city";
import { Wordmark } from "./wordmark";

const FULL: Record<Locale, string> = { en: "English", gu: "ગુજરાતી", hi: "हिन्दी" };

export function Header({
  locale,
  t,
  cities,
}: {
  locale: Locale;
  t: SiteMessages["nav"];
  cities: { slug: string; name: string }[];
}) {
  const pathname = usePathname() ?? `/${locale}`;
  const rest = pathname.replace(/^\/(en|gu|hi)(?=\/|$)/, "");
  const light = /^\/(book|bookings|pay)(\/|$)/.test(rest);
  const [menu, setMenu] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenu(false);
  }
  const links = [
    { href: "/movies", label: t.films },
    { href: "/cinemas", label: t.cinemas },
    { href: "/offers", label: t.offers },
    { href: "/help", label: t.help },
  ];
  const active = (href: string) => rest === href || rest.startsWith(`${href}/`);

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--line)] bg-[var(--bg)] transition-colors duration-[900ms]">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-6 px-5 md:h-16 md:px-10 xl:px-16">
        <Link href={`/${locale}`} className="-mx-1 rounded-xs px-1" aria-label="Interval, home">
          <Wordmark className="text-[26px] md:text-[30px]" />
        </Link>

        {!light && (
          <nav aria-label={t.primary} className="ml-6 hidden lg:block">
            <ul className="flex items-center gap-1">
              {links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={`/${locale}${l.href}`}
                    aria-current={active(l.href) ? "page" : undefined}
                    className={cn(
                      "group relative flex h-10 items-center gap-2 rounded-xs px-3 text-[15px] transition-colors",
                      active(l.href) ? "text-[var(--fg)]" : "text-ink-2 hover:text-[var(--fg)]",
                    )}
                  >
                    {active(l.href) && (
                      <motion.span
                        layoutId="nav-mark"
                        aria-hidden
                        className="bg-exit block size-1.5"
                        transition={spring.press}
                      />
                    )}
                    {l.label}
                    <span
                      aria-hidden
                      className="absolute inset-x-3 bottom-1.5 h-px origin-left scale-x-0 bg-current transition-transform duration-300 ease-[var(--ease-out)] group-hover:scale-x-100"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <div className="ml-auto flex items-center gap-1 md:gap-2">
          {!light && <CityPicker t={t} cities={cities} className="hidden sm:flex" />}
          <LanguageSwitch
            locale={locale}
            rest={rest}
            label={t.language}
            className={cn(light ? "flex" : "hidden md:flex")}
          />
          {!light && (
            <Link
              href={`/${locale}/bookings`}
              className="text-ink-2 hidden h-10 items-center rounded-xs px-3 text-[15px] transition-colors hover:text-[var(--fg)] xl:flex"
            >
              {t.bookings}
            </Link>
          )}
          {!light && (
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-expanded={menu}
              aria-controls="site-menu"
              className="-mr-2 flex h-11 items-center gap-3 rounded-xs px-2 lg:hidden"
            >
              <span className="micro">{t.menu}</span>
              <span aria-hidden className="flex w-5 flex-col gap-[5px]">
                <span className="h-px w-full bg-current" />
                <span className="h-px w-3/5 bg-current" />
              </span>
            </button>
          )}
        </div>
      </div>
      <MobileMenu
        open={menu}
        onClose={() => setMenu(false)}
        locale={locale}
        rest={rest}
        t={t}
        links={links}
        active={active}
        cities={cities}
      />
    </header>
  );
}

function CityPicker({
  t,
  cities,
  className,
}: {
  t: SiteMessages["nav"];
  cities: { slug: string; name: string }[];
  className?: string;
}) {
  const city = useCity();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const still = useStillCut();
  const current = cities.find((c) => c.slug === city);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${t.city}: ${current?.name ?? t.allCities}`}
        className="hover:bg-paper-3 house:hover:bg-house-2 flex h-10 items-center gap-2 rounded-xs px-3 transition-colors"
      >
        <PinIcon />
        <span className="micro">{current?.name ?? t.allCities}</span>
        <motion.svg
          aria-hidden
          viewBox="0 0 10 10"
          className="size-2.5"
          animate={{ rotate: open ? 180 : 0 }}
          transition={spring.press}
        >
          <path d="M2 3.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </motion.svg>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            aria-label={t.chooseCity}
            initial={still ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: still ? 0 : -4 }}
            transition={{ duration: 0.18, ease: ease.out }}
            className="shadow-float absolute top-full right-0 mt-2 w-56 border border-[var(--line)] bg-[var(--bg)] py-2"
          >
            <li className="micro text-ink-3 px-4 pt-1 pb-2">{t.chooseCity}</li>
            {[{ slug: "", name: t.allCities }, ...cities].map((c) => (
              <li key={c.slug || "all"}>
                <button
                  type="button"
                  role="option"
                  aria-selected={city === c.slug}
                  onClick={() => {
                    setCity(c.slug);
                    setOpen(false);
                  }}
                  className="hover:bg-paper-2 house:hover:bg-house-2 flex w-full items-center justify-between px-4 py-2.5 text-left text-[15px] transition-colors"
                >
                  {c.name}
                  {city === c.slug && <span aria-hidden className="bg-exit size-1.5" />}
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

function LanguageSwitch({
  locale,
  rest,
  label,
  className,
}: {
  locale: Locale;
  rest: string;
  label: string;
  className?: string;
}) {
  return (
    <ul aria-label={label} className={cn("items-center", className)}>
      {LOCALES.map((l, i) => (
        <li key={l} className="flex items-center">
          {i > 0 && <span aria-hidden className="bg-rule-strong house:bg-house-3 h-3 w-px" />}
          <Link
            href={`/${l}${rest}`}
            onClick={() => {
              document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
            }}
            hrefLang={l}
            lang={l}
            aria-label={l === "en" ? FULL.en : undefined}
            aria-current={l === locale ? "true" : undefined}
            className={cn(
              "flex h-10 items-center justify-center rounded-xs px-2.5 text-[14px] transition-colors",
              l === locale
                ? "font-semibold text-[var(--fg)]"
                : "text-ink-3 house:text-house-ink-3 hover:text-[var(--fg)]",
            )}
          >
            {l === "en" ? "EN" : FULL[l]}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function MobileMenu({
  open,
  onClose,
  locale,
  rest,
  t,
  links,
  active,
  cities,
}: {
  open: boolean;
  onClose: () => void;
  locale: Locale;
  rest: string;
  t: SiteMessages["nav"];
  links: { href: string; label: string }[];
  active: (href: string) => boolean;
  cities: { slug: string; name: string }[];
}) {
  const still = useStillCut();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
      prev?.focus?.();
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          id="site-menu"
          role="dialog"
          aria-modal="true"
          aria-label={t.menu}
          className="bg-paper text-ink fixed inset-0 z-[65] flex flex-col lg:hidden"
          initial={still ? { opacity: 0 } : { clipPath: "inset(0 0 100% 0)" }}
          animate={still ? { opacity: 1 } : { clipPath: "inset(0 0 0% 0)" }}
          exit={still ? { opacity: 0 } : { clipPath: "inset(0 0 100% 0)" }}
          transition={{ duration: still ? 0.12 : 0.5, ease: ease.reel }}
        >
          <div className="border-rule flex h-14 items-center justify-between border-b px-5">
            <Wordmark className="text-[26px]" />
            <button
              type="button"
              onClick={onClose}
              className="-mr-2 flex h-11 items-center gap-3 px-2"
            >
              <span className="micro">{t.closeMenu}</span>
              <svg aria-hidden viewBox="0 0 16 16" className="size-4">
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.2" />
              </svg>
            </button>
          </div>
          <nav aria-label={t.primary} className="flex-1 overflow-y-auto px-5 pt-6">
            <ol>
              {[
                { href: "", label: t.home },
                ...links,
                { href: "/bookings", label: t.bookings },
              ].map((l, i) => (
                <motion.li
                  key={l.href}
                  className="border-rule border-b"
                  initial={still ? false : { opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.04, duration: 0.4, ease: ease.out }}
                >
                  <Link
                    href={`/${locale}${l.href}`}
                    aria-current={(l.href ? active(l.href) : rest === "") ? "page" : undefined}
                    className="flex items-baseline gap-4 py-4"
                  >
                    <span className="micro text-ink-3 tabular w-6">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="font-display text-[40px] leading-none">{l.label}</span>
                    {(l.href ? active(l.href) : rest === "") && (
                      <span aria-hidden className="bg-exit ml-auto size-2 self-center" />
                    )}
                  </Link>
                </motion.li>
              ))}
            </ol>
          </nav>
          <div className="border-rule flex flex-col gap-4 border-t px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            <div>
              <p className="micro text-ink-3">{t.city}</p>
              <CityChips t={t} cities={cities} />
            </div>
            <div className="flex items-center justify-between">
              <p className="micro text-ink-3">{t.language}</p>
              <LanguageSwitch
                locale={locale}
                rest={rest}
                label={t.language}
                className="-mr-2 flex"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function CityChips({
  t,
  cities,
}: {
  t: SiteMessages["nav"];
  cities: { slug: string; name: string }[];
}) {
  const city = useCity();
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {[{ slug: "", name: t.allCities }, ...cities].map((c) => (
        <button
          key={c.slug || "all"}
          type="button"
          aria-pressed={city === c.slug}
          onClick={() => setCity(c.slug)}
          className={cn(
            "h-9 rounded-xs border px-3 text-sm transition-colors",
            city === c.slug ? "border-ink bg-ink text-paper" : "border-rule-strong",
          )}
        >
          {c.name}
        </button>
      ))}
    </div>
  );
}

function PinIcon() {
  return (
    <svg aria-hidden viewBox="0 0 12 14" className="h-3.5 w-3">
      <path
        d="M6 13s4.5-4.2 4.5-7.4A4.5 4.5 0 0 0 1.5 5.6C1.5 8.8 6 13 6 13z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
      />
      <circle cx="6" cy="5.6" r="1.5" fill="currentColor" />
    </svg>
  );
}
