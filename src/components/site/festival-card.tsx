import Image from "next/image";
import Link from "next/link";
import { cn } from "@/components/ui/cn";
import type { Film } from "@/lib/catalog";
import { heroUrl } from "@/lib/catalog/urls";
import "./festivals.css";

const LEADS: Record<string, { film: string; className?: string }> = {
  uttarayan: { film: "amba", className: "fest-off-logo" },
  eid: { film: "yeh-prem-mol-liya", className: "object-[50%_8%]!" },
  diwali: { film: "ramayana-rise-of-a-legend" },
};

/** A still from a film that belongs to the festival, or nine lamps when none is on our screens. */
export function FestivalPicture({
  slug,
  films,
  priority,
}: {
  slug: string;
  films: Film[];
  priority?: boolean;
}) {
  const lead = LEADS[slug];
  const film = films.find(
    (f) => f.slug === lead?.film && f.status === "now_showing" && f.backdropUrl,
  );
  if (!film) return <span aria-hidden className="fest-still fest-lamps" />;
  return (
    <Image
      src={heroUrl(film)}
      alt=""
      fill
      priority={priority}
      sizes="100vw"
      className={cn("fest-still", lead.className)}
    />
  );
}

/** One festival as a wide strip of screen, lit by the still of its lead film. */
export function FestivalStrip({
  href,
  name,
  dates,
  state,
  blurb,
  picture,
}: {
  href: string;
  name: string;
  dates: string;
  state: string;
  blurb: string;
  picture: React.ReactNode;
}) {
  return (
    <Link href={href} className="fest">
      {picture}
      <span className="gutter relative z-[1] w-full py-6 md:py-3">
        <h2 className="text-[clamp(34px,4.6vw,92px)] leading-[0.95] font-[800] tracking-[-0.04em] [font-stretch:122%]">
          {name}
        </h2>
        <span className="mt-1.5 block text-[clamp(15px,1.1vw,19px)] font-[600]">
          {dates}
          <span className="text-fg-2 font-[500]"> · {state}</span>
        </span>
        <span className="fest-more block max-w-[46ch] pt-2 text-[16px] leading-relaxed">
          {blurb}
        </span>
      </span>
    </Link>
  );
}
