"use client";
import Image from "next/image";
import { useMemo } from "react";
import { hallFromMap, Stage } from "@/components/world";
import { cn } from "@/components/ui";
import type { ShowInfo } from "./format";
import { useHall, useShowMap } from "./use-hall";
import "./hall.css";

const FRAME = { x: 0.34, y: 0.41 };
const PHONE = { y: 0.325 };

/** The view from the guest's own seat, behind whatever the page puts over it. */
export function SeatStage({
  show,
  seats,
  house = 0,
  className,
  children,
}: {
  show: ShowInfo;
  seats: string[];
  house?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const hall = useHall();
  const map = useShowMap(show.id);
  const key = seats.join();
  const spec = useMemo(() => {
    if (!map || !key) return null;
    const own = new Set(key.split(","));
    return hallFromMap({
      ...map,
      seats: map.seats.map((s) => (own.has(s.id) ? { ...s, mine: true } : s)),
    });
  }, [map, key]);
  return (
    <Stage
      view="seat"
      seatId={seats[0]}
      film={show.film.backdrop}
      hall={spec}
      house={house}
      frame={FRAME}
      phone={PHONE}
      className={cn("bk-hall", className)}
      data-hall={hall}
    >
      {hall !== "on" && (
        <div className="bk-hall-wait" aria-hidden>
          <Image
            src={show.film.backdrop}
            alt=""
            fill
            sizes="70vw"
            unoptimized={!show.film.backdrop.startsWith("https://image.tmdb.org/")}
          />
        </div>
      )}
      {children}
    </Stage>
  );
}
