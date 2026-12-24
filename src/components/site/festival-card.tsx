import Image from "next/image";
import Link from "next/link";
import type { Film } from "@/lib/catalog";
import { FESTIVALS, festivalLineup } from "@/lib/catalog/site-rules";
import "./festivals.css";

/** Each festival's lead film: one already on our screens, and not the same one twice. */
export function festivalLeads(all: Film[]) {
  const leads = new Map<string, Film>();
  const pool = all.filter((f) => f.backdropUrl && f.status === "now_showing");
  for (const f of FESTIVALS) {
    const line = festivalLineup(f, pool, pool.length);
    const lead = line.find((x) => ![...leads.values()].includes(x)) ?? line[0];
    if (lead) leads.set(f.slug, lead);
  }
  return leads;
}

/** One festival as a wide strip of screen, lit by the still of its lead film. */
export function FestivalStrip({
  href,
  name,
  dates,
  state,
  blurb,
  image,
}: {
  href: string;
  name: string;
  dates: string;
  state: string;
  blurb: string;
  image: string | null;
}) {
  return (
    <Link href={href} className="fest">
      {image && <Image src={image} alt="" fill sizes="100vw" className="fest-still" />}
      <span className="gutter w-full py-6 md:py-3">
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
