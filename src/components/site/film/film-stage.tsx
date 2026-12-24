"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Stage, useWorldStatus, world, type HallSpec } from "@/components/world";

/** The film on the hall's screen. The camera walks to the side aisle as the showtimes come up. */
export function FilmStage({
  film,
  board,
  children,
}: {
  film: string;
  board: React.ReactNode;
  children: React.ReactNode;
}) {
  const [aside, setAside] = useState(false);
  const { ready, supported } = useWorldStatus();
  const edge = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = edge.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => setAside(e.isIntersecting || e.boundingClientRect.top < 0),
      { rootMargin: "0px 0px -45% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Stage
      view={aside ? "side" : "house"}
      film={film}
      house={aside ? 0.3 : 0.08}
      frame={aside ? { x: 0.42, y: 0.34 } : { y: 0.365, zoom: 0.74 }}
      phone={aside ? { y: 0.26 } : { y: 0.3, zoom: 0.96 }}
      className="relative isolate"
    >
      <div
        aria-hidden
        data-gone={ready || undefined}
        data-now={!supported || undefined}
        className="hero-fallback absolute inset-x-0 top-0 -z-10 h-[max(620px,100svh)]"
      >
        <Image
          src={film}
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[60%_25%]"
        />
        <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--color-bg)_6%,rgb(10_10_9/0.76)_36%,rgb(10_10_9/0.05)_72%,rgb(10_10_9/0.45))]" />
      </div>
      <div className="relative flex min-h-[max(620px,100svh)] flex-col justify-end pt-[46svh] pb-[max(112px,calc(env(safe-area-inset-bottom)+104px))]">
        {ready && (
          <div
            aria-hidden
            className="absolute inset-x-0 bottom-0 -z-10 h-[62%] bg-[linear-gradient(0deg,rgb(10_10_9/0)_0%,rgb(10_10_9/0.78)_22%,rgb(10_10_9/0.62)_55%,rgb(10_10_9/0)_100%)]"
          />
        )}
        {children}
      </div>
      <div ref={edge} />
      {board}
    </Stage>
  );
}

/** Puts a real hall behind the page and says which one it is. */
export function HallNote({
  hall,
  children,
}: {
  hall: HallSpec | null;
  children?: React.ReactNode;
}) {
  const { ready } = useWorldStatus();
  const key = hall?.key;
  useEffect(() => {
    if (hall) world.set({ hall });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!children) return null;
  return (
    <p
      data-on={ready || undefined}
      className="text-fg-3 mt-3 hidden text-[14px] opacity-0 transition-opacity duration-1000 data-on:block data-on:opacity-100"
    >
      {children}
    </p>
  );
}
