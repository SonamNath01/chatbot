import Link from "next/link";
import { ViewTransition } from "react";
import { Tilt } from "@/components/motion/tilt";
import { cn } from "@/components/ui/cn";
import type { Film } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { tr, type SiteMessages } from "@/messages/site";
import { Poster } from "./poster";

export const fmtRuntime = (min: number) =>
  `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;

export function FilmCard({
  film,
  locale,
  t,
  morph,
  className,
  size = "md",
  extra,
}: {
  film: Film;
  locale: Locale;
  t: SiteMessages;
  morph?: boolean;
  className?: string;
  size?: "sm" | "md";
  extra?: React.ReactNode;
}) {
  const local = locale !== "en" ? film.titleLocal[locale] : undefined;
  const poster = (
    <Poster
      film={film}
      alt={film.title}
      className="group-hover:shadow-lift w-full shadow-[0_1px_0_rgb(17_17_16/0.06)] transition-shadow duration-300"
    />
  );
  return (
    <Link
      prefetch
      href={`/${locale}/movies/${film.slug}`}
      className={cn("group block rounded-xs", className)}
    >
      <Tilt>
        {morph ? (
          <ViewTransition name={`poster-${film.slug}`} share="morph" default="none">
            {poster}
          </ViewTransition>
        ) : (
          poster
        )}
      </Tilt>
      <span className="mt-3 block">
        <span
          className={cn(
            "font-display block leading-[1.05] underline decoration-transparent decoration-1 underline-offset-4 transition-colors group-hover:decoration-current",
            size === "sm" ? "text-[20px]" : "text-[24px]",
          )}
        >
          {film.title}
        </span>
        {local && <span className="text-ink-3 mt-0.5 block text-sm">{local}</span>}
        <span className="micro text-ink-3 house:text-house-ink-3 mt-2.5 flex items-center gap-2">
          <span className="border border-current px-1 py-px leading-none">{film.certificate}</span>
          <span className="truncate">
            {tr(t.langs, film.languages[0] ?? film.originalLanguage)}
            {film.languages.length > 1 && ` +${film.languages.length - 1}`}
          </span>
          <span aria-hidden>·</span>
          <span className="tabular whitespace-nowrap">{fmtRuntime(film.runtimeMin)}</span>
        </span>
        {extra}
      </span>
    </Link>
  );
}
