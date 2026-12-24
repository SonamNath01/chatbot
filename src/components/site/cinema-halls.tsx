"use client";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/components/ui/cn";
import { hallFromLayout, Stage, useWorldStatus, world, type View } from "@/components/world";
import { fmt, type Locale } from "@/lib/i18n";
import type { ScreenLayout } from "@/lib/types";
import { hallCopy } from "@/messages/site/hall";
import { HallShape } from "./hall-plan";

export interface Hall {
  id: string;
  name: string;
  formats: string;
  seats: string;
  premium: string | null;
  layout: ScreenLayout;
  film: { title: string; still: string } | null;
}

const LOOKS = ["house", "seat", "plan", "audience"] as const;

/** Stand in any hall of a cinema, look at it from four places, or sit in a seat picked from above. */
export function CinemaHalls({
  halls,
  locale,
  onHall,
  children,
}: {
  halls: Hall[];
  locale: Locale;
  onHall?: (id: string) => void;
  children: React.ReactNode;
}) {
  const copy = hallCopy(locale);
  const { ready, supported } = useWorldStatus();
  const [at, setAt] = useState(0);
  const [view, setView] = useState<View>("house");
  const [seat, setSeat] = useState<string | null>(null);
  const h = halls[at];
  const hall = useMemo(() => hallFromLayout(h.id, h.layout, 0.3), [h]);

  useEffect(() => {
    if (!ready) return;
    world.onPick = (id) => {
      setSeat(id);
      setView("seat");
    };
    return () => {
      world.onPick = null;
    };
  }, [ready]);

  const middle = () => {
    const depth = Math.max(...hall.seats.map((s) => s.y)) * 0.62;
    const off = (s: (typeof hall.seats)[number]) =>
      Math.abs(s.x - (hall.columns - 1) / 2) + Math.abs(s.y - depth) * 1.4;
    return hall.seats.filter((s) => s.state === "free").sort((a, b) => off(a) - off(b))[0]?.id;
  };
  const look = (v: (typeof LOOKS)[number]) => {
    setSeat(v === "seat" ? (middle() ?? null) : null);
    setView(v);
  };
  const enter = (i: number) => {
    setAt(i);
    setSeat(null);
    setView("house");
    onHall?.(halls[i].id);
  };

  return (
    <Stage
      view={view}
      seatId={seat}
      hall={hall}
      film={h.film?.still}
      house={view === "house" ? 0.4 : view === "seat" ? 0.05 : 0.75}
      pick={view === "plan"}
      frame={view === "plan" ? { x: 0.62, y: 0.42, zoom: 0.9 } : { y: 0.36, zoom: 0.74 }}
      phone={view === "plan" ? { y: 0.3, zoom: 0.8 } : { y: 0.27, zoom: 0.96 }}
      data-stage-pick
      className={cn("relative isolate", view === "plan" && "cursor-pointer")}
    >
      {h.film && (
        <div
          aria-hidden
          data-gone={ready || undefined}
          data-now={!supported || undefined}
          className="hero-fallback absolute inset-0 -z-10"
        >
          <Image
            key={h.film.still}
            src={h.film.still}
            alt=""
            fill
            priority={at === 0}
            sizes="100vw"
            className="animate-fade object-cover object-[50%_25%]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--color-bg)_10%,rgb(10_10_9/0.8)_46%,rgb(10_10_9/0.3)_80%,rgb(10_10_9/0.6))]" />
        </div>
      )}
      {ready && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[64%] bg-[linear-gradient(0deg,var(--color-bg)_0%,rgb(10_10_9/0.84)_34%,rgb(10_10_9/0.5)_64%,rgb(10_10_9/0)_100%)]"
        />
      )}
      <div className="gutter flex min-h-[max(680px,100svh)] flex-col justify-end pt-[38svh] pb-[92px]">
        <div data-stage-ui onClick={(e) => e.stopPropagation()}>
          {children}
          {supported && (
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-1">
              <div
                role="group"
                aria-label={copy.look}
                className="no-scrollbar -mx-[var(--gutter)] flex gap-5 overflow-x-auto px-[var(--gutter)] md:mx-0 md:px-0"
              >
                {LOOKS.map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={view === v}
                    onClick={() => look(v)}
                    className="text-fg-2 hover:text-fg aria-pressed:text-fg group flex h-11 shrink-0 items-center gap-2.5 text-[15px] font-[600] transition-colors"
                  >
                    <i
                      aria-hidden
                      className="bg-line-2 group-aria-pressed:bg-amber h-1 w-4 rounded-full transition-colors group-aria-pressed:shadow-[0_5px_12px_-1px_rgb(243_182_91/0.55)]"
                    />
                    {copy.looks[v]}
                  </button>
                ))}
              </div>
              <p aria-live="polite" className="text-fg-2 text-[14.5px]">
                {seat
                  ? fmt(copy.seat, { row: seat.replace(/\d+$/, ""), n: seat.replace(/^\D+/, "") })
                  : view === "plan"
                    ? copy.sitHint
                    : h.film && fmt(copy.onScreen, { film: h.film.title })}
              </p>
            </div>
          )}
          <div
            role="group"
            aria-label={copy.chooseHall}
            className="no-scrollbar -mx-[var(--gutter)] mt-3 flex items-end gap-x-[clamp(22px,2.6vw,52px)] overflow-x-auto px-[var(--gutter)] pt-3 [--seat:4.2px] 2xl:[--seat:5.4px]"
          >
            {halls.map((x, i) => (
              <button
                key={x.id}
                type="button"
                aria-pressed={i === at}
                onClick={() => enter(i)}
                className="text-fg-3 hover:text-fg-2 aria-pressed:text-fg group shrink-0 text-start transition-colors duration-400"
              >
                <HallShape layout={x.layout} className="group-aria-pressed:text-amber" />
                <span className="mt-3 block text-[16.5px] leading-tight font-[660]">{x.name}</span>
                <span className="text-fg-2 mt-0.5 block text-[13.5px] whitespace-nowrap">
                  {x.seats}
                </span>
                <span className="text-fg-2 block text-[13.5px] whitespace-nowrap">
                  {x.formats}
                  {x.premium && <span className="text-amber"> · {x.premium}</span>}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Stage>
  );
}
