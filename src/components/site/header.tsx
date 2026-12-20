"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HumanCheck } from "@/components/human-check";
import { cn } from "@/components/ui/cn";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { LOCALE_COOKIE, LOCALES, type Locale } from "@/lib/i18n/config";
import { ease } from "@/lib/motion";
import type { SiteMessages } from "@/messages/site";
import { setCity, useCity } from "./city";
import { Icon } from "./icons";
import { Wordmark } from "./wordmark";

const FULL: Record<Locale, string> = { en: "English", gu: "ગુજરાતી", hi: "हिन्दी" };
const SHORT: Record<Locale, string> = { en: "EN", gu: "ગુ", hi: "हि" };

const onScroll = (cb: () => void) => {
  addEventListener("scroll", cb, { passive: true });
  return () => removeEventListener("scroll", cb);
};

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
  const booking = /^\/(book|bookings|pay)(\/|$)/.test(rest);
  const scrolled = useSyncExternalStore(
    onScroll,
    () => scrollY > 24,
    () => false,
  );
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
  const solid = booking || scrolled;

  return (
    <>
      <HumanCheck />
      <header
        data-site-header
        data-solid={solid || undefined}
        className={cn(
          "gutter group/bar z-40 flex h-[60px] items-center gap-1.5 transition-[background-color,box-shadow,backdrop-filter] duration-400 lg:h-[68px] lg:gap-7",
          booking ? "sticky top-0" : "fixed inset-x-0 top-0",
          solid && "material shadow-[0_1px_0_var(--color-line)]",
          "before:pointer-events-none before:absolute before:inset-[0_0_-40px] before:-z-10 before:bg-[linear-gradient(rgb(10_10_9/0.55),rgb(10_10_9/0))] before:transition-opacity before:duration-400 data-solid:before:opacity-0",
        )}
      >
        <Link
          href={`/${locale}`}
          className="-mx-1.5 rounded-[10px] px-1.5 py-1.5 transition-transform active:scale-95"
          aria-label="Max Cinema, home"
        >
          <Wordmark className="text-[19px] lg:text-[21px]" />
        </Link>

        {!booking && (
          <nav aria-label={t.primary} className="hidden lg:block">
            <ul className="flex gap-1">
              {links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={`/${locale}${l.href}`}
                    aria-current={active(l.href) ? "page" : undefined}
                    className="text-fg-2 hover:text-fg aria-[current=page]:bg-fg/10 aria-[current=page]:text-fg flex h-9 items-center rounded-full px-3.5 text-[15px] font-[540] transition-colors"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <span className="flex-1" />

        {!booking && <CityPicker t={t} cities={cities} />}
        <LanguageSwitch
          locale={locale}
          rest={rest}
          label={t.language}
          className={booking ? "flex" : "hidden lg:flex"}
        />
        {!booking && (
          <>
            <Link
              href={`/${locale}/movies`}
              aria-label={t.search}
              className="hover:bg-fg/10 hidden size-11 place-items-center rounded-full transition-[background-color,transform] active:scale-90 sm:grid"
            >
              <Icon name="search" className="size-[22px]" />
            </Link>
            <Link
              href={`/${locale}/me`}
              aria-label={t.myMax}
              className="hover:bg-fg/10 hidden size-11 place-items-center rounded-full transition-[background-color,transform] active:scale-90 sm:grid"
            >
              <Icon name="user" className="size-[22px]" />
            </Link>
            <button
              type="button"
              onClick={() => setMenu(true)}
              aria-expanded={menu}
              aria-controls="site-menu"
              aria-label={t.menu}
              className="hover:bg-fg/10 -mr-2 grid size-11 place-items-center rounded-full transition-[background-color,transform] active:scale-90 lg:hidden"
            >
              <Icon name="menu" className="size-6" />
            </button>
          </>
        )}
      </header>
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
    </>
  );
}

function CityPicker({
  t,
  cities,
}: {
  t: SiteMessages["nav"];
  cities: { slug: string; name: string }[];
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
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${t.city}: ${current?.name ?? t.allCities}`}
        className="bg-fg/8 hover:bg-fg/14 flex h-10 max-w-[44vw] items-center gap-1.5 rounded-full pr-3.5 pl-3 text-[15px] font-[560] transition-[background-color,transform] active:scale-95"
      >
        <Icon name="pin" className="text-fg-2 size-[18px] shrink-0" />
        <span className="truncate">{current?.name ?? t.allCities}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            role="listbox"
            aria-label={t.chooseCity}
            initial={still ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: still ? 0 : -6, scale: still ? 1 : 0.98 }}
            transition={{ duration: 0.3, ease: ease.out }}
            className="material absolute top-full right-0 mt-2 w-60 origin-top-right rounded-[18px] p-1.5 shadow-[inset_0_0_0_1px_var(--color-line-2),0_18px_50px_rgb(0_0_0/0.45)]"
          >
            <li className="text-fg-3 px-3 pt-2 pb-1.5 text-[13px] font-[560]">{t.chooseCity}</li>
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
                  className="hover:bg-fg/10 flex h-11 w-full items-center justify-between rounded-[12px] px-3 text-left text-[15px] transition-colors"
                >
                  {c.name}
                  {city === c.slug && <Icon name="check" className="text-amber size-[18px]" />}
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
  full,
  className,
}: {
  locale: Locale;
  rest: string;
  label: string;
  full?: boolean;
  className?: string;
}) {
  return (
    <ul aria-label={label} className={cn("bg-fg/8 gap-0.5 rounded-full p-[3px]", className)}>
      {LOCALES.map((l) => (
        <li key={l} className="flex">
          <Link
            href={`/${l}${rest}`}
            onClick={() => {
              document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
            }}
            hrefLang={l}
            lang={l}
            aria-label={full ? undefined : FULL[l]}
            aria-current={l === locale ? "true" : undefined}
            className={cn(
              "flex h-[34px] min-w-9 items-center justify-center rounded-full px-2.5 text-[14px] font-[560] transition-colors",
              l === locale ? "bg-fg text-bg" : "text-fg-2 hover:text-fg",
              full && "h-10 px-4 text-[15px]",
            )}
          >
            {full ? FULL[l] : SHORT[l]}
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
  const city = useCity();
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
  const items = [
    { href: "", label: t.home },
    ...links,
    { href: "/me", label: t.myMax },
    { href: "/bookings", label: t.bookings },
  ];
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          id="site-menu"
          role="dialog"
          aria-modal="true"
          aria-label={t.menu}
          className="text-fg fixed inset-0 z-[65] flex flex-col bg-[rgb(10_10_9/0.86)] backdrop-blur-[28px] backdrop-saturate-150 lg:hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: still ? 0.12 : 0.35, ease: ease.out }}
        >
          <div className="gutter flex h-[60px] shrink-0 items-center justify-between">
            <Wordmark className="text-[19px]" />
            <button
              type="button"
              onClick={onClose}
              aria-label={t.closeMenu}
              className="bg-fg/10 -mr-1 grid size-11 place-items-center rounded-full transition-transform active:scale-90"
            >
              <Icon name="close" className="size-[22px]" />
            </button>
          </div>
          <nav aria-label={t.primary} className="gutter flex-1 overflow-y-auto pt-6">
            <ul className="flex flex-col gap-1">
              {items.map((l, i) => {
                const on = l.href ? active(l.href) : rest === "";
                return (
                  <motion.li
                    key={l.href}
                    initial={still ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.06 + i * 0.045, duration: 0.6, ease: ease.out }}
                  >
                    <Link
                      href={`/${locale}${l.href}`}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between py-2.5 text-[34px] leading-tight font-[780] tracking-[-0.03em] [font-stretch:118%] transition-colors",
                        on ? "text-fg" : "text-fg-2 active:text-fg",
                      )}
                    >
                      {l.label}
                      {on && <span aria-hidden className="bg-amber size-2 rounded-full" />}
                    </Link>
                  </motion.li>
                );
              })}
            </ul>
          </nav>
          <div className="gutter flex flex-col gap-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_-1px_0_var(--color-line)]">
            <div>
              <p className="text-fg-3 text-[13.5px] font-[560]">{t.city}</p>
              <div className="no-scrollbar -mx-[var(--gutter)] mt-2.5 flex gap-2 overflow-x-auto px-[var(--gutter)]">
                {[{ slug: "", name: t.allCities }, ...cities].map((c) => (
                  <button
                    key={c.slug || "all"}
                    type="button"
                    aria-pressed={city === c.slug}
                    onClick={() => setCity(c.slug)}
                    className={cn(
                      "h-10 shrink-0 rounded-full px-4 text-[15px] font-[560] transition-colors",
                      city === c.slug ? "bg-fg text-bg" : "bg-fg/8 text-fg-2",
                    )}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-fg-3 text-[13.5px] font-[560]">{t.language}</p>
              <LanguageSwitch
                locale={locale}
                rest={rest}
                label={t.language}
                full
                className="mt-2.5 inline-flex"
              />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
