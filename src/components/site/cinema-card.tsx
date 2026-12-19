"use client";
import Link from "next/link";
import { cn } from "@/components/ui/cn";
import type { ScreenLayout } from "@/lib/types";
import { useCity } from "./city";
import { HallPlan } from "./hall-plan";
import { Icon } from "./icons";

export interface CinemaCardData {
  slug: string;
  name: string;
  area: string;
  citySlug: string;
  features: string;
  layout: ScreenLayout | null;
  foot: string;
  meta: string;
}

/** A cinema as a card: its biggest hall's seat plan, name, area, what's inside, and a way in. */
export function CinemaCard({
  c,
  href,
  near,
  className,
}: {
  c: CinemaCardData;
  href: string;
  near: string;
  className?: string;
}) {
  const city = useCity();
  return (
    <Link
      href={href}
      className={cn(
        "group bg-bg-1 rim hover:bg-bg-2 relative flex flex-col rounded-[22px] p-[clamp(18px,1.6vw,26px)] transition-[background-color,transform] duration-600 ease-[var(--ease-out)] hover:-translate-y-[3px] active:scale-[0.985]",
        className,
      )}
    >
      {city === c.citySlug && (
        <span className="bg-fg text-bg absolute top-[clamp(18px,1.6vw,26px)] right-[clamp(18px,1.6vw,26px)] rounded-full px-2.5 py-1 text-[12.5px] font-[650]">
          {near}
        </span>
      )}
      {c.layout && <HallPlan layout={c.layout} className="mb-[clamp(20px,2vw,32px)]" />}
      <h3 className="text-[clamp(18px,1.35vw,22px)] font-[680] tracking-[-0.015em] [font-stretch:110%]">
        {c.name}
      </h3>
      <p className="text-fg-2 mt-0.5 mb-3.5 text-[14.5px]">{c.area}</p>
      <p className="text-fg-3 mb-[18px] text-[13.5px] leading-[1.55]">{c.features}</p>
      <div className="mt-auto flex items-center justify-between pt-3.5 text-[14px] font-[600] shadow-[0_-1px_0_var(--color-line)]">
        <span className="flex items-center gap-1.5">
          {c.foot}
          <Icon
            name="arrow"
            className="size-[18px] transition-transform duration-400 ease-[var(--ease-out)] group-hover:translate-x-1"
          />
        </span>
        <span className="text-fg-2 font-[500]">{c.meta}</span>
      </div>
    </Link>
  );
}
