import Link from "next/link";
import { ViewTransition } from "react";
import { cn } from "@/components/ui/cn";
import type { Film } from "@/lib/catalog";
import type { Locale } from "@/lib/i18n";
import { tr, type SiteMessages } from "@/messages/site";
import { Lift } from "./lift";
import { Poster } from "./poster";

export const fmtRuntime = (min: number) =>
  `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;

/** Poster card: the still lifts toward the pointer; title and one quiet line of meta below. */
export function FilmCard({
  film,
  locale,
  t,
  morph,
  className,
  tag,
  extra,
  priority,
}: {
  film: Film;
  locale: Locale;
  t: SiteMessages;
  morph?: boolean;
  className?: string;
  size?: "sm" | "md";
  tag?: React.ReactNode;
  extra?: React.ReactNode;
  priority?: boolean;
}) {
  const local = locale !== "en" ? film.titleLocal[locale] : undefined;
  const poster = <Poster film={film} alt="" className="rounded-[inherit]" priority={priority} />;
  return (
    <Link
      prefetch
      href={`/${locale}/movies/${film.slug}`}
      className={cn("group block rounded-[14px]", className)}
    >
      <Lift className="aspect-[2/3]">
        {tag}
        {morph ? (
          <ViewTransition name={`poster-${film.slug}`} share="morph" default="none">
            {poster}
          </ViewTransition>
        ) : (
          poster
        )}
      </Lift>
      <span className="mx-0.5 mt-3 block truncate text-[15.5px] leading-tight font-[600]">
        {local ?? film.title}
      </span>
      <span className="text-fg-3 mx-0.5 mt-1 block truncate text-[13.5px]">
        {film.certificate} · {tr(t.langs, film.languages[0] ?? film.originalLanguage)}
        {film.languages.length > 1 && ` +${film.languages.length - 1}`} ·{" "}
        {fmtRuntime(film.runtimeMin)}
      </span>
      {extra}
    </Link>
  );
}
