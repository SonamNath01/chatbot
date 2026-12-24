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
  frame,
  className,
  children,
  ...rest
}: Omit<Shot, "hall"> & { hall?: HallSpec | null } & Omit<
    React.HTMLAttributes<HTMLElement>,
    "children"
  > & {
    children?: React.ReactNode;
  }) {
  const ref = useRef<HTMLElement>(null);
  const key = JSON.stringify(frame ?? null);
  useEffect(() => {
    world.set({
      view,
      seatId,
      house,
      pick,
      frame,
      ...(film ? { film } : {}),
      ...(hall ? { hall } : {}),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, seatId, film, hall, house, pick, key]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let hide: (() => void) | null = null;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) hide ??= world.show();
      else {
        hide?.();
        hide = null;
      }
    });
    io.observe(el);
    return () => {
      io.disconnect();
      hide?.();
    };
  }, []);
  return (
    <section ref={ref} className={className} {...rest}>
      {children}
    </section>
  );
}
