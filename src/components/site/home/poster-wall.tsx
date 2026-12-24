import Image from "next/image";
import Link from "next/link";
import { ViewTransition } from "react";
import { fmtRuntime, Poster } from "@/components/poster";
import type { Film } from "@/lib/catalog";
import { posterUrl } from "@/lib/catalog/urls";
import type { Locale } from "@/lib/i18n";
import { tr, type SiteMessages } from "@/messages/site";

/** Posters in the foyer: lit one at a time by the pointer, each reflected in the polished floor. */
export function PosterWall({
  title,
  more,
  films,
  locale,
  t,
}: {
  title: string;
  more: { href: string; label: string };
  films: Film[];
  locale: Locale;
  t: SiteMessages;
}) {
  return (
    <section id="now" aria-labelledby="now-title" className="pt-[clamp(72px,9vw,140px)]">
      <div className="gutter flex items-end justify-between gap-6">
        <h2 id="now-title" className="font-display text-display-m">
          {title}
        </h2>
        <Link
          href={more.href}
          className="text-fg-2 hover:text-fg flex h-11 items-center text-[15px] font-[560] transition-colors"
        >
          {more.label}
        </Link>
      </div>
      <ul className="wall no-scrollbar mt-7 flex snap-x scroll-px-[var(--gutter)] gap-[clamp(14px,1.6vw,30px)] overflow-x-auto px-[var(--gutter)] pt-3">
        {films.map((f) => (
          <li key={f.id} className="w-[clamp(168px,19vw,330px)] shrink-0 snap-start">
            <Link
              prefetch
              href={`/${locale}/movies/${f.slug}`}
              className="group block rounded-[5px]"
            >
              <span className="wall-poster screen-edge relative block aspect-[2/3]">
                <ViewTransition name={`poster-${f.slug}`} share="morph" default="none">
                  <Poster film={f} alt="" className="rounded-[inherit]" />
                </ViewTransition>
              </span>
              <span aria-hidden className="wall-floor relative block h-[86px] overflow-hidden">
                <span className="absolute inset-x-0 top-1 block aspect-[2/3] -scale-y-100">
                  <Image
                    src={posterUrl(f)}
                    alt=""
                    fill
                    sizes="96px"
                    quality={75}
                    unoptimized={!f.posterUrl}
                    className="object-cover"
                  />
                </span>
              </span>
              <span className="relative z-10 -mt-14 block">
                <span className="block truncate text-[16.5px] leading-tight font-[640]">
                  {(locale !== "en" && f.titleLocal[locale]) || f.title}
                </span>
                <span className="text-fg-2 mt-1 block truncate text-[14px]">
                  {f.certificate} · {tr(t.langs, f.languages[0] ?? f.originalLanguage)}
                  {f.languages.length > 1 && ` +${f.languages.length - 1}`} ·{" "}
                  {fmtRuntime(f.runtimeMin)}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
