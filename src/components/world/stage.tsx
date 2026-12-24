"use client";
import { useEffect, useRef } from "react";
import type { HallSpec } from "./hall";
import { world, type Shot } from "./store";

/**
 * A page region that looks into the hall. While any part of it is on screen the hall renders behind it,
 * framed by the shot passed in. Give it a transparent background and put a still inside as the fallback.
 */
export function Stage({
  view,
  seatId,
  film,
  hall,
  house = 0,
  pick = false,
  lit = true,
  frame,
  phone,
  reel,
  className,
  children,
  ...rest
}: Omit<Shot, "hall" | "screening"> & { hall?: HallSpec | null } & Omit<
    React.HTMLAttributes<HTMLElement>,
    "children"
  > & { children?: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const directing = useRef(false);
  const shot = useRef<Partial<Shot>>({});
  const key = JSON.stringify([frame, phone]);
  useEffect(() => {
    shot.current = {
      view,
      seatId,
      house,
      pick,
      lit,
      frame,
      phone,
      ...(reel ? { reel } : {}),
      ...(film ? { film } : {}),
      ...(hall ? { hall } : {}),
    };
    if (directing.current) world.set(shot.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, seatId, film, hall, house, pick, lit, reel, key]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let hide: (() => void) | null = null;
    const seen = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) hide ??= world.show();
      else {
        hide?.();
        hide = null;
      }
    });
    // Two stages can share a page: the one nearer the middle of the viewport directs the camera.
    const centre = new IntersectionObserver(
      ([e]) => {
        directing.current = e.isIntersecting;
        if (e.isIntersecting) world.set(shot.current);
      },
      { rootMargin: "-40% 0px -40% 0px" },
    );
    seen.observe(el);
    centre.observe(el);
    return () => {
      seen.disconnect();
      centre.disconnect();
      directing.current = false;
      hide?.();
    };
  }, []);
  return (
    <section
      ref={ref}
      data-stage-look={view === "seat" || undefined}
      className={className}
      {...rest}
    >
      {children}
    </section>
  );
}
