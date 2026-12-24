"use client";
import { useEffect, useRef } from "react";
import { seatHints } from "@/lib/booking/seat-rules";
import { fmt } from "@/lib/i18n";
import { formatINR } from "@/lib/money";
import type { SeatMapData, SeatMapSeat } from "@/lib/types";
import type { BookingMessages } from "@/messages/booking";

type Move = "left" | "right" | "front" | "behind";
const KEYS: Record<string, Move> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "front",
  ArrowDown: "behind",
};
const PATH: Record<Move, string> = {
  left: "m14 6-6 6 6 6",
  right: "m10 6 6 6-6 6",
  front: "m6 14 6-6 6 6",
  behind: "m6 10 6 6 6-6",
};

function neighbour(map: SeatMapData, from: SeatMapSeat, move: Move) {
  const open = map.seats.filter((s) => s.id !== from.id && (s.state === "available" || s.mine));
  if (move === "left" || move === "right") {
    const side = move === "left" ? -1 : 1;
    return open
      .filter((s) => s.y === from.y && Math.sign(s.x - from.x) === side)
      .sort((a, b) => Math.abs(a.x - from.x) - Math.abs(b.x - from.x))[0];
  }
  const way = move === "front" ? -1 : 1;
  return open
    .filter((s) => Math.sign(s.y - from.y) === way)
    .sort(
      (a, b) =>
        Math.abs(a.y - from.y) - Math.abs(b.y - from.y) ||
        Math.abs(a.x - from.x) - Math.abs(b.x - from.x),
    )[0];
}

/** What you see from a chair in the hall: which seat it is, and the way to the free seats around it. */
export function SitView({
  map,
  seatId,
  t,
  onMove,
  onToggle,
  onStand,
}: {
  map: SeatMapData;
  seatId: string;
  t: BookingMessages["map"];
  onMove: (id: string) => void;
  onToggle: (seat: SeatMapSeat) => void;
  onStand: () => void;
}) {
  const seat = map.seats.find((s) => s.id === seatId);
  const standRef = useRef<HTMLButtonElement>(null);
  const go = (move: Move) => {
    const next = seat && neighbour(map, seat, move);
    if (next) onMove(next.id);
  };

  useEffect(() => standRef.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onStand();
      if (!KEYS[e.key]) return;
      e.preventDefault();
      go(KEYS[e.key]);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });

  if (!seat) return null;
  const labels: Record<Move, string> = {
    left: t.sitLeft,
    right: t.sitRight,
    front: t.sitFront,
    behind: t.sitBehind,
  };
  return (
    <div
      className="bk-sitting"
      data-stage-ui
      role="group"
      aria-label={fmt(t.sitIn, { seat: seat.label })}
    >
      <div className="bk-sitting-seat" aria-live="polite">
        <p key={seat.id} className="bk-sitting-no">
          {seat.label}
        </p>
        <p>
          <b>{t.categories[seat.category]}</b> ·{" "}
          <span className="bk-num">{formatINR(seat.pricePaise)}</span>
          {seat.mine && <span className="bk-sitting-mine"> · {t.yourSeat}</span>}
        </p>
        <p className="bk-sitting-hints">
          {seatHints(seat, map)
            .map((h) => t.hints[h])
            .join(" · ")}
        </p>
      </div>
      <div className="bk-moves">
        {(Object.keys(PATH) as Move[]).map((m) => (
          <button
            key={m}
            type="button"
            data-move={m}
            aria-label={labels[m]}
            title={labels[m]}
            disabled={!neighbour(map, seat, m)}
            onClick={() => go(m)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d={PATH[m]} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        ))}
      </div>
      <div className="bk-sitting-do">
        <button
          type="button"
          className={seat.mine ? "bk-stand" : "bk-cta bk-lamp"}
          disabled={!seat.mine && seat.state !== "available"}
          onClick={() => onToggle(seat)}
        >
          {seat.mine ? t.leaveSeat : t.takeSeat}
        </button>
        <button
          ref={standRef}
          type="button"
          className={seat.mine ? "bk-cta" : "bk-stand"}
          data-stand
          onClick={onStand}
        >
          {t.standUp}
        </button>
      </div>
    </div>
  );
}
