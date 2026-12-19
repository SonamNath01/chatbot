"use client";
import { useState } from "react";
import { Projector, type TeaserCard } from "@/components/motion/projector";
import type { FilmPalette } from "@/lib/types";

export function Trailer({
  palette,
  teaser,
  label,
  play,
  stop,
  note,
}: {
  palette: FilmPalette;
  teaser: TeaserCard;
  label: string;
  play: string;
  stop: string;
  note: string;
}) {
  const [on, setOn] = useState(false);
  return (
    <figure className="relative">
      <div className="bg-house relative aspect-[16/10] overflow-hidden md:aspect-[2.2/1]">
        <Projector
          palette={palette}
          teaser={on ? teaser : null}
          onTeaserEnd={() => setOn(false)}
          label={label}
        />
        <button
          type="button"
          onClick={() => setOn((o) => !o)}
          aria-pressed={on}
          className="group bg-paper/95 text-ink hover:bg-paper absolute bottom-3 left-3 flex h-11 items-center gap-3 rounded-xs pr-4 pl-1.5 transition-colors md:bottom-5 md:left-5"
        >
          <span className="bg-exit grid size-8 place-items-center text-white transition-transform group-active:scale-90">
            <svg aria-hidden viewBox="0 0 12 12" className="size-3">
              {on ? (
                <path d="M3 2h2v8H3zM7 2h2v8H7z" fill="currentColor" />
              ) : (
                <path d="M3 1.5l7 4.5-7 4.5z" fill="currentColor" />
              )}
            </svg>
          </span>
          <span className="text-[15px] font-medium">{on ? stop : play}</span>
        </button>
      </div>
      <figcaption className="micro text-ink-3 mt-2">{note}</figcaption>
    </figure>
  );
}
