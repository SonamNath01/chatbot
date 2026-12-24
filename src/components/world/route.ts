/** Beats of the one-take scroll: leave the seat, reach the screen, pass through, then stop at every film. */
export const REACH = 1;
export const THROUGH = 1.55;
export const FIRST = 2.4;
const HOLD = 0.75;

export const beats = (films: number) => FIRST + films - 1 + HOLD;
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** The film the camera is at for a scroll position from 0 to 1, or -1 before the first one. */
export const filmOn = (progress: number, films: number) => {
  const beat = progress * beats(films);
  return beat < FIRST - 0.55 ? -1 : Math.min(films - 1, Math.max(0, Math.round(beat - FIRST)));
};
/** Travel eases in and out of each stop, so the camera lingers without ever halting. */
export const linger = (x: number) => {
  const i = Math.floor(x);
  const f = x - i;
  const e = f * f * f * (f * (f * 6 - 15) + 10);
  return i + f * 0.22 + e * 0.78;
};
