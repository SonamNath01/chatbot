"use client";
import Image from "next/image";
import { viewFromSeat } from "@/lib/booking/seat-rules";
import type { SeatMapData, SeatMapSeat } from "@/lib/types";
import { Dialog } from "@/components/ui/dialog";
import { fill, type SeatMapLabels } from "./labels";

/** A computed picture of the screen from one seat: perspective, size and angle from the seat's place in the hall. */
export function ViewFromSeat({
  seat,
  map,
  backdrop,
  labels,
  onClose,
}: {
  seat: SeatMapSeat | null;
  map: SeatMapData;
  backdrop?: string | null;
  labels: SeatMapLabels;
  onClose: () => void;
}) {
  const v = seat ? viewFromSeat(seat, map) : null;
  const rowsAhead = seat ? map.rows.filter((r) => r.y < seat.y).length : 0;
  return (
    <Dialog
      open={!!seat}
      onClose={onClose}
      title={seat ? fill(labels.viewTitle, { seat: seat.label }) : ""}
      description={labels.viewNote}
    >
      {seat && v && (
        <div className="bk-vfs" aria-hidden>
          <div
            className="bk-vfs-screen"
            style={{
              transform: `translate(${v.shiftX}%, ${-v.lookUp * 1.2}%) rotateX(${v.lookUp}deg) rotateY(${-v.rotateY}deg) scale(${v.scale})`,
            }}
          >
            {backdrop && (
              <Image
                src={backdrop}
                alt=""
                fill
                sizes="420px"
                unoptimized={!backdrop.startsWith("https://image.tmdb.org/")}
              />
            )}
          </div>
          <div className="bk-vfs-rows">
            {Array.from({ length: Math.min(5, rowsAhead) }, (_, i) => (
              <i key={i} style={{ "--k": i } as React.CSSProperties} />
            ))}
          </div>
        </div>
      )}
      <button type="button" className="bk-pill mt-5" onClick={onClose}>
        {labels.close}
      </button>
    </Dialog>
  );
}
