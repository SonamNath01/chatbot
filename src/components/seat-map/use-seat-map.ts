"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { suggestBestSeats } from "@/lib/booking/seat-rules";
import type { SeatCategory, SeatMapData, SeatMapSeat } from "@/lib/types";
import { toast } from "@/components/ui/toast";
import { fill, type SeatMapLabels } from "./labels";

export interface Ripple {
  seatId: string;
  key: number;
  kind: "booked" | "held" | "freed";
}

type HoldResponse =
  | { ok: true; expiresAt: string }
  | { ok: false; code: string; message: string; unavailable: string[] };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok && r.status !== 409) throw new Error(j?.error?.message ?? "Request failed");
  return j as T;
}

export function useSeatMap(
  showId: string,
  opts: {
    maxSeats: number;
    labels: SeatMapLabels;
    initialSelection?: string[];
    liveToasts?: boolean;
  },
) {
  const [map, setMap] = useState<SeatMapData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const [busy, setBusy] = useState(false);
  const selectedRef = useRef<string[]>([]);
  const select = useCallback((next: string[] | ((s: string[]) => string[])) => {
    selectedRef.current = typeof next === "function" ? next(selectedRef.current) : next;
    setSelected(selectedRef.current);
  }, []);
  const rippleKey = useRef(0);
  const { labels } = opts;
  const maxSeats = Math.min(opts.maxSeats, map?.maxSeats ?? opts.maxSeats);

  const apply = useCallback(
    (m: SeatMapData) => {
      setError(null);
      setMap(m);
      select(m.seats.filter((s) => s.mine).map((s) => s.id));
      setExpiresAt(m.holdExpiresAt);
      return m;
    },
    [select],
  );
  const fail = useCallback((e: unknown) => {
    setError(e instanceof Error ? e.message : "error");
    return null;
  }, []);
  const fetchMap = useCallback(
    () => api<SeatMapData>(`/api/shows/${showId}/seats`, { cache: "no-store" }),
    [showId],
  );
  const load = useCallback(() => fetchMap().then(apply, fail), [fetchMap, apply, fail]);

  useEffect(() => {
    let alive = true;
    fetchMap()
      .then(async (raw) => {
        if (!alive) return;
        const m = apply(raw);
        const want = (opts.initialSelection ?? []).filter((id) =>
          m.seats.some((s) => s.id === id && s.state === "available"),
        );
        if (!want.length) return;
        const r = await api<HoldResponse>("/api/holds", {
          method: "POST",
          body: JSON.stringify({ showId, seatIds: want }),
        }).catch(() => null);
        if (alive && r?.ok) {
          select((s) => [...new Set([...s, ...want])]);
          setExpiresAt(r.expiresAt);
        }
      })
      .catch((e) => alive && fail(e));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchMap]);

  useEffect(() => {
    if (typeof EventSource === "undefined") return;
    const es = new EventSource(`/api/shows/${showId}/live`);
    let opened = false;
    es.onopen = () => {
      if (opened) load();
      opened = true;
    };
    es.onmessage = (ev) => {
      let data: {
        type: string;
        changes?: { seatId: string; label: string; state: "available" | "held" | "booked" }[];
      };
      try {
        data = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (data.type !== "seats" || !data.changes) return;
      const mineNow = new Set(selectedRef.current);
      const foreign = data.changes.filter((c) => !(mineNow.has(c.seatId) && c.state === "held"));
      if (!foreign.length) return;
      setMap((m) =>
        m
          ? {
              ...m,
              seats: m.seats.map((s) => {
                const c = foreign.find((x) => x.seatId === s.id);
                if (!c || s.state === "blocked") return s;
                return {
                  ...s,
                  state: c.state,
                  mine: mineNow.has(s.id) && c.state !== "booked" ? s.mine : false,
                };
              }),
            }
          : m,
      );
      const lost = foreign.filter((c) => mineNow.has(c.seatId) && c.state === "booked");
      if (lost.length) select((s) => s.filter((id) => !lost.some((l) => l.seatId === id)));
      const fresh = foreign.map((c) => ({
        seatId: c.seatId,
        kind: (c.state === "available" ? "freed" : c.state) as Ripple["kind"],
        key: ++rippleKey.current,
      }));
      setRipples((r) => [...r.slice(-12), ...fresh]);
      setTimeout(
        () => setRipples((r) => r.filter((x) => !fresh.some((f) => f.key === x.key))),
        1400,
      );
      if (opts.liveToasts !== false) {
        const booked = foreign.filter((c) => c.state === "booked");
        if (booked.length === 1)
          toast({ title: fill(labels.justBooked, { seat: booked[0].label }), tone: "live" });
        else if (booked.length > 1)
          toast({
            title: fill(labels.justBooked, { seat: booked.map((b) => b.label).join(", ") }),
            tone: "live",
          });
      }
    };
    return () => es.close();
  }, [showId, load, select, labels.justBooked, opts.liveToasts]);

  const setSeatState = (ids: string[], patch: Partial<SeatMapSeat>) =>
    setMap((m) =>
      m ? { ...m, seats: m.seats.map((s) => (ids.includes(s.id) ? { ...s, ...patch } : s)) } : m,
    );

  const toggle = useCallback(
    async (seat: SeatMapSeat) => {
      const isSel = selectedRef.current.includes(seat.id);
      if (isSel) {
        select((s) => s.filter((x) => x !== seat.id));
        setSeatState([seat.id], { state: "available", mine: false });
        api("/api/holds", {
          method: "DELETE",
          body: JSON.stringify({ showId, seatIds: [seat.id] }),
        }).catch(() => {});
        if (selectedRef.current.length <= 1) setExpiresAt(null);
        return;
      }
      if (seat.state !== "available") return;
      if (selectedRef.current.length >= maxSeats) {
        toast({ title: fill(labels.maxSeats, { max: maxSeats }), tone: "warning" });
        return;
      }
      select((s) => [...s, seat.id]);
      setSeatState([seat.id], { state: "held", mine: true });
      try {
        const r = await api<HoldResponse>("/api/holds", {
          method: "POST",
          body: JSON.stringify({ showId, seatIds: [seat.id] }),
        });
        if (r.ok) setExpiresAt(r.expiresAt);
        else {
          select((s) => s.filter((x) => x !== seat.id));
          setSeatState([seat.id], {
            state: r.code === "TOO_MANY_SEATS" ? "available" : "held",
            mine: false,
          });
          toast({
            title:
              r.code === "TOO_MANY_SEATS"
                ? fill(labels.maxSeats, { max: maxSeats })
                : labels.holdFailed,
            tone: "warning",
          });
        }
      } catch {
        select((s) => s.filter((x) => x !== seat.id));
        setSeatState([seat.id], { state: "available", mine: false });
        toast({ title: labels.holdFailed, tone: "error" });
      }
    },
    [showId, maxSeats, labels, select],
  );

  const holdBest = useCallback(
    async (
      count: number,
      category?: SeatCategory,
      opts: { row?: string; maxPricePaise?: number } = {},
    ) => {
      if (!map) return false;
      const mine = new Set(selectedRef.current);
      const view = {
        ...map,
        seats: map.seats.map((s) =>
          mine.has(s.id) ? { ...s, state: "available" as const, mine: false } : s,
        ),
      };
      const best = suggestBestSeats(view, Math.min(count, maxSeats), { category, ...opts });
      if (!best.length) {
        toast({ title: fill(labels.noBlock, { count }), tone: "warning" });
        return false;
      }
      setBusy(true);
      try {
        const keep = best.map((b) => b.id);
        const drop = [...mine].filter((id) => !keep.includes(id));
        if (drop.length)
          await api("/api/holds", {
            method: "DELETE",
            body: JSON.stringify({ showId, seatIds: drop }),
          });
        const r = await api<HoldResponse>("/api/holds", {
          method: "POST",
          body: JSON.stringify({ showId, seatIds: keep }),
        });
        if (!r.ok) {
          toast({ title: labels.holdFailed, tone: "warning" });
          await load();
          return false;
        }
        select(keep);
        setExpiresAt(r.expiresAt);
        setMap((m) =>
          m
            ? {
                ...m,
                seats: m.seats.map((s) =>
                  keep.includes(s.id)
                    ? { ...s, state: "held", mine: true }
                    : drop.includes(s.id)
                      ? { ...s, state: "available", mine: false }
                      : s,
                ),
              }
            : m,
        );
        return true;
      } catch {
        toast({ title: labels.holdFailed, tone: "error" });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [map, maxSeats, showId, labels, load, select],
  );

  const clear = useCallback(async () => {
    const ids = selectedRef.current;
    if (!ids.length) return;
    select([]);
    setSeatState(ids, { state: "available", mine: false });
    setExpiresAt(null);
    await api("/api/holds", { method: "DELETE", body: JSON.stringify({ showId }) }).catch(() => {});
  }, [showId, select]);

  return { map, error, selected, expiresAt, ripples, busy, toggle, holdBest, clear, reload: load };
}
