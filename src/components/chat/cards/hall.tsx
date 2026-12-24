import type { CardFilm } from "@/lib/types";

export const CELL = 14;
export const GAP = 4;
export const STEP = CELL + GAP;

/** Rows curve towards the screen at the ends, as they do in the hall. */
export const bend = (x: number, columns: number) =>
  CELL * 0.75 * (1 - ((x - (columns - 1) / 2) / Math.max(1, columns / 2)) ** 2);

/** A seat from behind: a rounded back between two arms. */
export const seatPath = (x: number, y: number) =>
  `M${x + 2} ${y + 3}a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v2.5h.5a1.5 1.5 0 0 1 1.5 1.5v4.5a1.5 1.5 0 0 1-1.5 1.5h-11a1.5 1.5 0 0 1-1.5-1.5v-4.5a1.5 1.5 0 0 1 1.5-1.5h.5Z`;

/** The film on the screen at the front of the plan, throwing its light on the first rows. */
export function HallScreen({ film }: { film: CardFilm }) {
  return (
    <div className="c-screenbox" aria-hidden>
      <div
        className="pic"
        style={film.backdropUrl ? { backgroundImage: `url(${film.backdropUrl})` } : undefined}
      />
    </div>
  );
}
