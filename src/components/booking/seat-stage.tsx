"use client";
import Image from "next/image";
import { useMemo } from "react";
import { hallFromMap, Stage } from "@/components/world";
import { cn } from "@/components/ui";
import { useHall, useShowMap } from "./use-hall";
import "./hall.css";

/** The view from the guest's own seat, behind whatever the page puts over it. */
export function SeatStage({
  showId,
  film,
  seats,
  house = 0,
  frame,
  phone,
  className,
  children,
}: {
  showId: string;
  film: string;
  seats: string[];
  house?: number;
  frame: { x?: number; y?: number; zoom?: number };
  phone: { x?: number; y?: number; zoom?: number };
  className?: string;
  children: React.ReactNode;
}) {
  const hall = useHall();
  const map = useShowMap(showId);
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
      film={film}
      hall={spec}
      house={house}
      frame={frame}
      phone={phone}
      className={cn("bk-hall", className)}
      data-hall={hall}
    >
      {hall !== "on" && (
        <div className="bk-hall-wait" aria-hidden>
          <Image
            src={film}
            alt=""
            fill
            sizes="70vw"
            unoptimized={!film.startsWith("https://image.tmdb.org/")}
          />
        </div>
      )}
      {children}
    </Stage>
  );
}
