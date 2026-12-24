"use client";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { cn } from "@/components/ui/cn";
import {
  canTilt,
  hallFromLayout,
  Stage,
  startTilt,
  useWorldStatus,
  world,
} from "@/components/world";
import { fmt } from "@/lib/i18n";
import type { ScreenLayout } from "@/lib/types";
import { HallPlan } from "../hall-plan";
import { Icon } from "../icons";
import type { HomeCopy } from "./copy";

export interface HallChoice {
  id: string;
  cinema: string;
  slug: string;
  name: string;
  capacity: number;
  layout: ScreenLayout;
}

const noChange = () => () => {};

/** Pick any seat in a real hall and sit in it. Without 3D it becomes the list of cinemas and their plans. */
export function AnySeat({
  halls,
  film,
  locale,
  copy,
}: {
  halls: HallChoice[];
  film: string;
  locale: string;
  copy: HomeCopy;
}) {
  const { ready, supported } = useWorldStatus();
  const [at, setAt] = useState(0);
  const [seat, setSeat] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const choice = halls[at];
  const hall = useMemo(() => hallFromLayout(choice.id, choice.layout, 0.42), [choice]);
  const free = useMemo(() => hall.seats.filter((s) => s.state === "free"), [hall]);

  useEffect(() => {
    if (!ready) return;
    const sit = (id: string) => free.some((s) => s.id === id) && setSeat(id);
    world.onPick = sit;
    world.onHover = setHover;
    return () => {
      world.onPick = null;
      world.onHover = null;
    };
  }, [ready, free]);

  const tiltable = useSyncExternalStore(noChange, canTilt, () => false);
  const [refused, setRefused] = useState(false);
  const [stopTilt, setStopTilt] = useState<(() => void) | null>(null);
  useEffect(() => () => stopTilt?.(), [stopTilt]);
  const stand = () => {
    setStopTilt(null);
    setSeat(null);
  };

  const cur = hall.seats.find((s) => s.id === seat);
  const step = (dx: number, dy: number) =>
    cur &&
    free
      .filter((s) => (dx ? s.y === cur.y && (s.x - cur.x) * dx > 0 : (s.y - cur.y) * dy > 0))
      .sort(
        (a, b) =>
          Math.abs(a.x - cur.x) +
          Math.abs(a.y - cur.y) * 3 -
          Math.abs(b.x - cur.x) -
          Math.abs(b.y - cur.y) * 3,
      )[0]?.id;
  const best = () => {
    const depth = Math.max(...hall.seats.map((s) => s.y)) * 0.66;
    const score = (s: (typeof free)[number]) =>
      Math.abs(s.x - (hall.columns - 1) / 2) + Math.abs(s.y - depth) * 1.4;
    setSeat([...free].sort((a, b) => score(a) - score(b))[0]?.id ?? null);
  };
  const choose = (i: number) => {
    stand();
    setHover(null);
    setAt(i);
  };
  const name = (id: string) =>
    fmt(copy.seat, { row: id.replace(/\d+$/, ""), n: id.replace(/^\D+/, "") });
  const moves = [
    ["left", step(-1, 0), "rotate-180"],
    ["front", step(0, -1), "-rotate-90"],
    ["back", step(0, 1), "rotate-90"],
    ["right", step(1, 0), ""],
  ] as const;

  if (!supported)
    return (
      <section aria-labelledby="halls-title" className="gutter bg-bg pt-[clamp(72px,9vw,140px)]">
        <h2 id="halls-title" className="font-display text-display-m">
          {copy.sitTitle}
        </h2>
        <ul className="mt-10 grid gap-x-12 gap-y-14 sm:grid-cols-2 xl:grid-cols-4">
          {halls.map((h) => (
            <li key={h.id}>
              <Link href={`/${locale}/cinemas/${h.slug}`} className="group block rounded-[6px]">
                <HallPlan layout={h.layout} />
                <span className="mt-6 flex items-center justify-between text-[18px] font-[660]">
                  {h.cinema}
                  <Icon name="arrow" className="size-5" />
                </span>
                <span className="text-fg-2 text-[14.5px]">
                  {h.name} · {fmt(copy.seats, { n: h.capacity })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <Stage
      aria-labelledby="halls-title"
      view={seat ? "seat" : "plan"}
      seatId={seat}
      hall={hall}
      film={film}
      house={seat ? 0 : 0.55}
      pick={!seat}
      frame={seat ? { y: 0.46 } : { x: 0.64, zoom: 1.02 }}
      phone={seat ? { y: 0.36 } : { y: 0.55, zoom: 0.96 }}
      data-stage-pick
      className={cn(
        "relative h-[max(640px,100svh)] overflow-hidden",
        seat ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
      )}
    >
      <div
        data-seated={seat ? "" : undefined}
        className="gutter pointer-events-none absolute inset-x-0 top-[76px] transition-[opacity,transform] duration-700 ease-[var(--ease-out)] data-seated:-translate-y-4 data-seated:opacity-0 md:top-[clamp(84px,14vh,150px)]"
      >
        <h2
          id="halls-title"
          className="font-display text-display-m md:max-w-[11ch] md:text-[clamp(40px,4.4vw,76px)] md:leading-[0.96]"
        >
          {copy.sitTitle}
        </h2>
        <p className="text-fg-2 mt-4 max-w-[34ch] text-[16px] max-md:hidden">{copy.sitLead}</p>
      </div>

      <div
        data-stage-ui
        className="gutter absolute inset-x-0 bottom-[max(104px,calc(env(safe-area-inset-bottom)+96px))] flex flex-wrap items-end justify-between gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        {seat && cur ? (
          <>
            <div>
              <p
                aria-live="polite"
                className="text-[clamp(26px,3vw,46px)] leading-none font-[780] [font-stretch:118%]"
              >
                {name(seat)}
              </p>
              <p className="text-fg-2 mt-2.5 text-[15.5px]">
                {choice.name}, {choice.cinema}
                <span className="text-fg-3 ml-3">{copy.look}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {moves.map(([k, to, turn]) => (
                <button
                  key={k}
                  type="button"
                  disabled={!to}
                  aria-label={copy.move[k]}
                  onClick={() => to && setSeat(to)}
                  className="material hover:bg-fg/16 grid size-12 place-items-center rounded-full transition-[background-color,transform,opacity] active:scale-90 disabled:opacity-35"
                >
                  <Icon name="arrow" className={cn("size-5", turn)} />
                </button>
              ))}
              {tiltable && !refused && (
                <button
                  type="button"
                  aria-pressed={!!stopTilt}
                  aria-label={copy.tilt}
                  onClick={async () => {
                    const stop = stopTilt ? null : await startTilt();
                    setRefused(!stopTilt && !stop);
                    setStopTilt(() => stop);
                  }}
                  className="material aria-pressed:text-amber grid size-12 place-items-center rounded-full transition-[color,transform] active:scale-90"
                >
                  <Icon name="tilt" className="size-[22px]" />
                </button>
              )}
              <button
                type="button"
                onClick={stand}
                className="material hover:bg-fg/16 h-12 rounded-full px-5 text-[15px] font-[620] transition-[background-color,transform] active:scale-95"
              >
                {copy.stand}
              </button>
              <Link
                href={`/${locale}/cinemas/${choice.slug}`}
                className="bg-fg text-bg flex h-12 items-center rounded-full px-6 text-[15px] font-[640] transition-transform hover:bg-white active:scale-95"
              >
                {fmt(copy.hallTimes, { cinema: choice.cinema })}
              </Link>
            </div>
          </>
        ) : (
          <>
            <ul
              aria-label={copy.chooseHall}
              className="no-scrollbar max-md:-mx-[var(--gutter)] max-md:flex max-md:w-screen max-md:gap-5 max-md:overflow-x-auto max-md:px-[var(--gutter)]"
            >
              {halls.map((h, i) => (
                <li key={h.id}>
                  <button
                    type="button"
                    aria-pressed={i === at}
                    onClick={() => choose(i)}
                    className="text-fg-3 hover:text-fg aria-pressed:text-fg group flex min-h-11 items-center gap-3 text-left text-[15.5px] font-[600] whitespace-nowrap transition-colors md:text-[17px]"
                  >
                    <i
                      aria-hidden
                      className="bg-line-2 group-aria-pressed:bg-amber h-1 w-4 shrink-0 rounded-full group-aria-pressed:shadow-[0_5px_12px_-1px_rgb(243_182_91/0.55)]"
                    />
                    <span>
                      {h.cinema}
                      <span className="text-fg-3 ml-2 text-[14px] font-[480] max-md:hidden">
                        {h.name}, {fmt(copy.seats, { n: h.capacity })}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-4">
              <span
                aria-hidden
                className="text-fg-2 text-[15px] font-[600] tabular-nums max-md:hidden"
              >
                {hover && name(hover)}
              </span>
              <button
                type="button"
                disabled={!ready}
                onClick={best}
                className="bg-fg text-bg h-12 rounded-full px-6 text-[15px] font-[640] transition-[background-color,transform,opacity] hover:bg-white active:scale-95 disabled:opacity-50"
              >
                {copy.sitBest}
              </button>
            </div>
          </>
        )}
      </div>
    </Stage>
  );
}
