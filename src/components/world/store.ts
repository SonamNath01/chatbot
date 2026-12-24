"use client";
import { useSyncExternalStore } from "react";
import type { HallSpec } from "./hall";

/**
 * Where the camera is.
 * - `house`: the middle of the hall, film ahead. The default for heroes.
 * - `opening`: beside the projector, before the film starts.
 * - `plan`: above the screen end looking down the rows, for picking a seat.
 * - `seat`: in one seat (`seatId`), eyes on the screen.
 * - `screen`: square on to the screen, for a trailer.
 * - `audience`: under the screen looking back at the rows.
 * - `side`: along the wall, for quieter pages.
 * - `passage`: one take from the seat, through the screen, past every film in `reel`. Scrubbed by `world.progress`.
 */
export type View =
  "house" | "opening" | "plan" | "seat" | "screen" | "audience" | "side" | "passage";

export interface Frame {
  x?: number;
  y?: number;
  zoom?: number;
}

export interface Shot {
  view: View;
  seatId?: string | null;
  /** Image on the screen: any URL the image optimiser accepts. */
  film?: string | null;
  hall?: HallSpec | null;
  /** House lights, 0 (film running) to 1 (doors open). */
  house?: number;
  /** Seats can be hovered and picked. */
  pick?: boolean;
  /** Screen centre as a fraction of the viewport, so the picture can sit clear of the UI. */
  frame?: Frame;
  /** Replaces `frame` on tall, narrow screens. */
  phone?: Frame;
  /** False keeps the projector off, so the hall waits with its house lights. */
  lit?: boolean;
  /** Pictures for the screens in the passage. */
  reel?: string[];
  /** A trailer is laid over the screen: the room flickers with it. */
  screening?: boolean;
}

export interface WorldStatus {
  ready: boolean;
  supported: boolean;
}

type Listener = () => void;
const DEFAULT: Shot = { view: "house", house: 0 };

let shot: Shot = DEFAULT;
let status: WorldStatus = { ready: false, supported: true };
let regions = 0;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());

export const subscribeWorld = (l: Listener) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const world = {
  shot: () => shot,
  status: () => status,
  visible: () => regions > 0,
  /** Replaces the parts of the shot you pass and keeps the rest. */
  set(next: Partial<Shot>) {
    shot = { ...shot, ...next };
    emit();
  },
  setStatus(next: Partial<WorldStatus>) {
    status = { ...status, ...next };
    emit();
  },
  /** A page region that shows the hall. The renderer sleeps when none is on screen. */
  show() {
    regions++;
    emit();
    return () => {
      regions--;
      emit();
    };
  },
  /** How far through the passage the page is scrolled, 0 to 1. */
  progress: 0,
  /** Seconds without input before the hall takes its interval. */
  idleAfter: 75,
  onHover: null as ((seatId: string | null) => void) | null,
  onPick: null as ((seatId: string) => void) | null,
  /** Screen rectangle in CSS pixels, set by the renderer each frame. */
  screenRect: { x: 0, y: 0, w: 0, h: 0 },
};

const SERVER: WorldStatus = { ready: false, supported: true };
export const useWorldStatus = () =>
  useSyncExternalStore(
    subscribeWorld,
    () => status,
    () => SERVER,
  );

if (process.env.NODE_ENV === "development" && typeof window !== "undefined")
  Object.assign(window, { __world: world });
