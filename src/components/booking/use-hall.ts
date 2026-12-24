"use client";
import { useEffect, useMemo, useState } from "react";
import { hallFromMap, useWorldStatus } from "@/components/world";
import { buildHall } from "@/components/world/hall";
import type { SeatMapData } from "@/lib/types";

/** Whether the 3D hall is showing. After a few seconds without it the page settles on its still layout. */
export function useHall(): "wait" | "on" | "off" {
  const { ready, supported } = useWorldStatus();
  const [late, setLate] = useState(false);
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setLate(true), 9000);
    return () => clearTimeout(timer);
  }, [ready]);
  return late || !supported ? "off" : ready ? "on" : "wait";
}

/** The hall of a show with its live seats. */
export function useShowMap(showId: string) {
  const [map, setMap] = useState<SeatMapData | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/shows/${showId}/seats`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((m) => alive && m && setMap(m))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [showId]);
  return map;
}

const PHONE = 1024;
/** Matches `--panel` in hall.css. */
const panelWidth = (w: number) => Math.min(680, Math.max(420, w * 0.35));
const HEADER = { phone: 60, wide: 68 };

/** Side panel width on wide screens, and the frame that fits every row in the space left over. */
export function usePlanFrame(map: SeatMapData | null) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const read = () => setSize({ w: innerWidth, h: innerHeight });
    read();
    let w = innerWidth;
    const resize = () => {
      if (innerWidth === w && innerWidth < PHONE) return;
      w = innerWidth;
      read();
    };
    addEventListener("resize", resize);
    return () => removeEventListener("resize", resize);
  }, []);
  const key = map?.screen.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hall = useMemo(() => (map ? buildHall(hallFromMap(map)) : null), [key]);
  return useMemo(() => {
    if (!size || !hall) return undefined;
    const { w, h } = size;
    const phone = w < PHONE;
    const panel = phone ? 0 : panelWidth(w);
    const top = phone ? HEADER.phone + 84 : HEADER.wide + 92;
    const bottom = phone ? h * 0.46 + 6 : h - 104;
    const depth = (hall.rows[hall.rows.length - 1].z - hall.rows[0].z + 3) / 2;
    const seats = hall.seats.map((s) => Math.abs(s.px));
    const across = Math.max(...seats) * 2 + 1;
    const own = Math.max(depth, (hall.halfWidth * 2 - 1.6) / 2 / (w / h));
    const half = Math.max(
      (0.63 * depth * h) / (bottom - top),
      (across * 1.25 * h) / (2 * 0.92 * (w - panel)),
    );
    return {
      x: (w - panel) / 2 / w,
      y: (top + bottom) / 2 / h - (0.07 * depth) / half,
      zoom: own / half,
    };
  }, [size, hall]);
}
