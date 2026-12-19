"use client";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { saveLayout } from "@/app/admin/(panel)/cinemas/actions";
import type { ScreenLayout, SeatCategory } from "@/lib/types";
import { Btn, Kbd, cx } from "./ui";
import { useAction } from "./use-action";

type Cell = { category: SeatCategory; blocked?: boolean; paired?: boolean } | null;
interface Grid {
  columns: number;
  aisles: number[];
  rows: { gapBefore: number; cells: Cell[] }[];
}
type Tool = SeatCategory | "blocked" | "eraser";

const ROW_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ".split("");
const MAX_ROWS = ROW_LETTERS.length;
const MAX_COLS = 48;
const STROKE: Record<SeatCategory, string> = {
  classic: "#9C988F",
  prime: "#E2B65C",
  recliner: "#D88A7E",
  wheelchair: "#1E7A46",
  companion: "#1E7A46",
};
const TOOLS: { id: Tool; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "prime", label: "Prime" },
  { id: "recliner", label: "Recliner" },
  { id: "wheelchair", label: "Wheelchair" },
  { id: "companion", label: "Companion" },
  { id: "blocked", label: "Blocked" },
  { id: "eraser", label: "Gap" },
];

function fromLayout(l: ScreenLayout): Grid {
  return {
    columns: l.columns,
    aisles: [...l.aisles],
    rows: l.rows.map((r) => {
      const cells: Cell[] = Array(l.columns).fill(null);
      for (const s of r.seats)
        cells[s.col] = {
          category: s.category ?? r.category,
          ...(s.blocked ? { blocked: true } : {}),
          ...(s.pair ? { paired: true } : {}),
        };
      return { gapBefore: r.gapBefore ?? 0, cells };
    }),
  };
}

/** Seats are numbered right to left (as printed in the hall); paired seats group in twos. */
function toLayout(g: Grid, exits: ScreenLayout["exits"]): ScreenLayout {
  return {
    version: 1,
    columns: g.columns,
    aisles: [...g.aisles].sort((a, b) => a - b),
    exits,
    rows: g.rows.map((r, ri) => {
      const label = ROW_LETTERS[ri];
      const seats = r.cells.flatMap((c, col) => (c && !g.aisles.includes(col) ? [{ c, col }] : []));
      const tally = new Map<SeatCategory, number>();
      seats.forEach(({ c }) => tally.set(c.category, (tally.get(c.category) ?? 0) + 1));
      const category =
        [...tally]
          .filter(([k]) => k !== "wheelchair" && k !== "companion")
          .sort((a, b) => b[1] - a[1])[0]?.[0] ??
        seats[0]?.c.category ??
        "classic";
      let pairNo = 0;
      let open = false;
      return {
        label,
        category,
        ...(r.gapBefore ? { gapBefore: r.gapBefore } : {}),
        seats: seats.map(({ c, col }, i) => {
          let pair: string | undefined;
          if (c.paired) {
            pair = `${label}${pairNo}`;
            if (open) pairNo++;
            open = !open;
          } else if (open) {
            open = false;
            pairNo++;
          }
          return {
            n: seats.length - i,
            col,
            ...(c.category !== category ? { category: c.category } : {}),
            ...(c.blocked ? { blocked: true } : {}),
            ...(pair ? { pair } : {}),
          };
        }),
      };
    }),
  };
}

const capacityOf = (g: Grid) =>
  g.rows.reduce(
    (n, r) => n + r.cells.filter((c, i) => c && !c.blocked && !g.aisles.includes(i)).length,
    0,
  );

const mk = (category: SeatCategory, blocked: boolean, paired?: boolean): Cell => ({
  category,
  ...(blocked ? { blocked: true } : {}),
  ...(paired ? { paired: true } : {}),
});

function paint(cell: Cell, tool: Tool, blockTo: boolean): Cell {
  if (tool === "eraser") return null;
  if (tool === "blocked")
    return cell || blockTo ? mk(cell?.category ?? "classic", blockTo, cell?.paired) : null;
  return mk(tool, false, cell?.paired && tool === "recliner");
}

export function LayoutEditor({
  screenId,
  layout,
  version: initialVersion,
  booked,
  canWrite,
}: {
  screenId: string;
  layout: ScreenLayout;
  version: number;
  booked: string[];
  canWrite: boolean;
}) {
  const [saved, setSaved] = useState(() => fromLayout(layout));
  const [grid, setGrid] = useState(saved);
  const [past, setPast] = useState<Grid[]>([]);
  const [future, setFuture] = useState<Grid[]>([]);
  const [tool, setTool] = useState<Tool>("prime");
  const [focus, setFocus] = useState({ r: 0, c: 0 });
  const [version, setVersion] = useState(initialVersion);
  const [drag, setDrag] = useState<{ axis: "rows" | "cols"; start: number; delta: number } | null>(
    null,
  );
  const [cell, setCell] = useState(24);
  const stroke = useRef<{ blockTo: boolean; seen: Set<string> } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const { pending, run } = useAction();
  const bookedSet = useMemo(() => new Set(booked), [booked]);
  const dirty = useMemo(() => JSON.stringify(grid) !== JSON.stringify(saved), [grid, saved]);
  const out = useMemo(() => toLayout(grid, layout.exits), [grid, layout.exits]);
  const labels = useMemo(
    () => out.rows.map((r) => new Map(r.seats.map((s) => [s.col, `${r.label}${s.n}`]))),
    [out],
  );
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    grid.rows.forEach((r) =>
      r.cells.forEach(
        (c, i) =>
          c &&
          !grid.aisles.includes(i) &&
          (m[c.blocked ? "blocked" : c.category] =
            (m[c.blocked ? "blocked" : c.category] ?? 0) + 1),
      ),
    );
    return m;
  }, [grid]);
  const capacity = capacityOf(grid);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setCell(Math.max(7, Math.min(28, Math.floor((e.contentRect.width - 72) / grid.columns)))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, [grid.columns]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const commit = (next: Grid | ((g: Grid) => Grid)) => {
    if (!canWrite) return;
    setPast((p) => [...p.slice(-59), grid]);
    setFuture([]);
    setGrid(next);
  };
  const undo = () => {
    if (!past.length) return;
    setFuture((f) => [grid, ...f]);
    setGrid(past[past.length - 1]);
    setPast((p) => p.slice(0, -1));
  };
  const redo = () => {
    if (!future.length) return;
    setPast((p) => [...p, grid]);
    setGrid(future[0]);
    setFuture((f) => f.slice(1));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input,textarea,select,[contenteditable]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[1-7]$/.test(e.key))
        setTool(TOOLS[Number(e.key) - 1].id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const paintAt = (r: number, c: number) => {
    const s = stroke.current;
    const key = `${r}:${c}`;
    if (!s || s.seen.has(key) || grid.aisles.includes(c)) return;
    s.seen.add(key);
    setGrid((g) => ({
      ...g,
      rows: g.rows.map((row, ri) =>
        ri !== r
          ? row
          : { ...row, cells: row.cells.map((x, ci) => (ci === c ? paint(x, tool, s.blockTo) : x)) },
      ),
    }));
  };
  const startStroke = (r: number, c: number) => {
    if (!canWrite || grid.aisles.includes(c)) return;
    setPast((p) => [...p.slice(-59), grid]);
    setFuture([]);
    stroke.current = { blockTo: !grid.rows[r].cells[c]?.blocked, seen: new Set() };
    paintAt(r, c);
  };
  const hit = (e: ReactPointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-rc]");
    if (!el) return null;
    const [r, c] = el.dataset.rc!.split(":").map(Number);
    return { r, c };
  };

  const toggleAisle = (c: number) =>
    commit((g) => {
      const on = !g.aisles.includes(c);
      return {
        ...g,
        aisles: on ? [...g.aisles, c] : g.aisles.filter((a) => a !== c),
        rows: on
          ? g.rows.map((row) => ({ ...row, cells: row.cells.map((x, i) => (i === c ? null : x)) }))
          : g.rows,
      };
    });
  const resize = (axis: "rows" | "cols", d: number) =>
    commit((g) => {
      if (axis === "rows") {
        const n = Math.max(1, Math.min(MAX_ROWS, g.rows.length + d));
        const last = g.rows[g.rows.length - 1];
        return {
          ...g,
          rows:
            n <= g.rows.length
              ? g.rows.slice(0, n)
              : [
                  ...g.rows,
                  ...Array.from({ length: n - g.rows.length }, () => ({
                    gapBefore: 0,
                    cells: last.cells.map(
                      (x) => x && { category: x.category, ...(x.paired ? { paired: true } : {}) },
                    ),
                  })),
                ],
        };
      }
      const n = Math.max(2, Math.min(MAX_COLS, g.columns + d));
      return {
        columns: n,
        aisles: g.aisles.filter((a) => a < n),
        rows: g.rows.map((row) => ({
          ...row,
          cells:
            n <= g.columns
              ? row.cells.slice(0, n)
              : [
                  ...row.cells,
                  ...Array.from({ length: n - g.columns }, () =>
                    row.cells[g.columns - 1]
                      ? { category: row.cells[g.columns - 1]!.category }
                      : null,
                  ),
                ],
        })),
      };
    });

  const onGridKey = (e: ReactKeyboardEvent) => {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    if (moves[e.key]) {
      e.preventDefault();
      const r = Math.max(0, Math.min(grid.rows.length - 1, focus.r + moves[e.key][0]));
      const c = Math.max(0, Math.min(grid.columns - 1, focus.c + moves[e.key][1]));
      setFocus({ r, c });
      gridRef.current?.querySelector<HTMLElement>(`[data-rc="${r}:${c}"]`)?.focus();
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      startStroke(focus.r, focus.c);
      stroke.current = null;
    }
  };

  const preview = drag ? Math.round(drag.delta / (cell + 2)) : 0;
  const ghostRows =
    drag?.axis === "rows"
      ? Math.max(-(grid.rows.length - 1), Math.min(MAX_ROWS - grid.rows.length, preview))
      : 0;
  const ghostCols =
    drag?.axis === "cols"
      ? Math.max(2 - grid.columns, Math.min(MAX_COLS - grid.columns, preview))
      : 0;
  const width = grid.columns * cell;
  const lockedLost = booked.filter(
    (l) => !out.rows.some((r) => r.seats.some((s) => `${r.label}${s.n}` === l && !s.blocked)),
  );

  const handle = (axis: "rows" | "cols") => ({
    onPointerDown: (e: ReactPointerEvent) => {
      if (!canWrite) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrag({ axis, start: axis === "rows" ? e.clientY : e.clientX, delta: 0 });
    },
    onPointerMove: (e: ReactPointerEvent) =>
      drag?.axis === axis &&
      setDrag({ ...drag, delta: (axis === "rows" ? e.clientY : e.clientX) - drag.start }),
    onPointerUp: () => {
      const d = axis === "rows" ? ghostRows : ghostCols;
      if (d) resize(axis, d);
      setDrag(null);
    },
    onPointerCancel: () => setDrag(null),
  });

  return (
    <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_280px]">
      <div className="flex min-w-0 flex-col gap-4">
        {canWrite && (
          <div
            className="flex flex-wrap items-center justify-between gap-2"
            role="toolbar"
            aria-label="Layout tools"
          >
            <div role="radiogroup" aria-label="Paint" className="flex max-w-full overflow-x-auto">
              {TOOLS.map((t, i) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={tool === t.id}
                  disabled={!canWrite}
                  onClick={() => setTool(t.id)}
                  title={`${t.label} (${i + 1})`}
                  className={cx(
                    "-ml-px flex min-h-10 shrink-0 items-center gap-2 border px-3 text-[13px] transition-colors first:ml-0 disabled:opacity-50",
                    tool === t.id
                      ? "border-ink bg-ink text-paper relative z-10"
                      : "border-rule-strong text-ink-2 hover:bg-paper-2 hover:text-ink",
                  )}
                >
                  <ToolSwatch tool={t.id} />
                  {t.label}
                </button>
              ))}
            </div>
            <div className="flex">
              <Btn
                size="sm"
                className="w-10 px-0 text-[18px]"
                variant="ghost"
                onClick={undo}
                disabled={!past.length}
                aria-label="Undo"
                title="Undo (⌘Z)"
              >
                ↶
              </Btn>
              <Btn
                size="sm"
                className="w-10 px-0 text-[18px]"
                variant="ghost"
                onClick={redo}
                disabled={!future.length}
                aria-label="Redo"
                title="Redo (⇧⌘Z)"
              >
                ↷
              </Btn>
            </div>
          </div>
        )}

        <div
          ref={wrap}
          className="bg-house text-house-ink relative overflow-hidden px-4 pt-6 pb-4 select-none sm:px-6"
        >
          <div className="mx-auto" style={{ width: width + 48 }}>
            <svg
              viewBox={`0 0 ${width} 40`}
              width={width}
              height={40}
              className="ml-12 block overflow-visible"
              aria-hidden
            >
              <path
                d={`M${width * 0.08} 34 L${width * 0.04} 40 L${width * 0.96} 40 L${width * 0.92} 34 Z`}
                fill="#FFF7E6"
                opacity="0.06"
              />
              <path
                d={`M${width * 0.06} 14 Q${width / 2} 2 ${width * 0.94} 14`}
                fill="none"
                stroke="#FFF7E6"
                strokeWidth="2"
              />
              <text
                x={width / 2}
                y={30}
                textAnchor="middle"
                fill="#9C988F"
                fontSize="10"
                letterSpacing="2.5"
                fontFamily="var(--font-mono)"
              >
                SCREEN
              </text>
            </svg>

            <div
              className="mt-2 ml-12 flex"
              style={{ width }}
              role="group"
              aria-label="Columns: click to toggle an aisle"
            >
              {Array.from({ length: grid.columns }, (_, c) => {
                const aisle = grid.aisles.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    disabled={!canWrite}
                    onClick={() => toggleAisle(c)}
                    aria-pressed={aisle}
                    aria-label={`Column ${c + 1}${aisle ? ", aisle" : ""}`}
                    style={{ width: cell }}
                    className={cx(
                      "group/col focus-visible:outline-house-ink flex h-5 items-end justify-center pb-1",
                      aisle ? "text-seat-prime" : "text-house-ink-3 hover:text-house-ink",
                    )}
                  >
                    <span
                      className={cx(
                        "block h-1.5 w-px transition-all group-hover/col:h-3",
                        aisle ? "bg-seat-prime h-3 w-0.5" : "bg-current",
                      )}
                    />
                  </button>
                );
              })}
            </div>

            <div
              ref={gridRef}
              role="grid"
              aria-label="Seat plan"
              aria-rowcount={grid.rows.length}
              aria-colcount={grid.columns}
              onKeyDown={onGridKey}
              className="relative"
            >
              {grid.rows.map((row, r) => (
                <div
                  key={r}
                  role="row"
                  className="group/row flex items-center"
                  style={{ marginTop: row.gapBefore ? cell * 0.7 : 2 }}
                >
                  <div className="flex w-12 shrink-0 items-center gap-1 pr-2">
                    <button
                      type="button"
                      disabled={!canWrite || r === 0}
                      onClick={() =>
                        commit((g) => ({
                          ...g,
                          rows: g.rows.map((x, i) =>
                            i === r ? { ...x, gapBefore: x.gapBefore ? 0 : 1 } : x,
                          ),
                        }))
                      }
                      aria-pressed={!!row.gapBefore}
                      aria-label={`Row ${ROW_LETTERS[r]}: ${row.gapBefore ? "remove" : "add"} walkway before`}
                      title={r === 0 ? undefined : "Toggle walkway before this row"}
                      className="text-house-ink-3 hover:bg-house-2 hover:text-house-ink focus-visible:outline-house-ink flex h-5 w-7 items-center justify-center font-mono text-[11px] transition-colors disabled:hover:bg-transparent"
                    >
                      {ROW_LETTERS[r]}
                    </button>
                    {canWrite && grid.rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          commit((g) => ({ ...g, rows: g.rows.filter((_, i) => i !== r) }))
                        }
                        aria-label={`Delete row ${ROW_LETTERS[r]}`}
                        className="text-house-ink-3 hover:text-exit focus-visible:outline-house-ink flex size-4 items-center justify-center font-mono text-[11px] opacity-0 transition-opacity group-hover/row:opacity-100 focus-visible:opacity-100"
                      >
                        ×
                      </button>
                    )}
                  </div>
                  <div
                    className="flex touch-none"
                    onPointerDown={(e) => {
                      const h = hit(e);
                      if (!h) return;
                      e.preventDefault();
                      setFocus(h);
                      startStroke(h.r, h.c);
                    }}
                    onPointerMove={(e) => {
                      if (!stroke.current) return;
                      const h = hit(e);
                      if (h) paintAt(h.r, h.c);
                    }}
                    onPointerUp={() => (stroke.current = null)}
                    onPointerLeave={(e) => e.buttons === 0 && (stroke.current = null)}
                  >
                    {row.cells.map((x, c) => {
                      const aisle = grid.aisles.includes(c);
                      const label = labels[r].get(c);
                      const locked = !!label && bookedSet.has(label);
                      return (
                        <div
                          key={c}
                          role="gridcell"
                          data-rc={`${r}:${c}`}
                          tabIndex={focus.r === r && focus.c === c ? 0 : -1}
                          aria-label={
                            aisle
                              ? "Aisle"
                              : x
                                ? `${label}, ${x.blocked ? "blocked" : x.category}${locked ? ", booked for an upcoming show" : ""}`
                                : "Gap"
                          }
                          title={label}
                          style={{ width: cell, height: cell }}
                          className={cx(
                            "focus-visible:ring-house-ink relative flex items-center justify-center outline-none focus-visible:z-10 focus-visible:ring-2",
                            canWrite && !aisle && "cursor-crosshair",
                            !aisle && "hover:bg-house-2",
                          )}
                        >
                          {aisle ? (
                            <span className="border-house-3 h-full w-px border-l border-dashed" />
                          ) : (
                            <SeatGlyph cell={x} size={cell} />
                          )}
                        </div>
                      );
                    })}
                    {ghostCols > 0 &&
                      Array.from({ length: ghostCols }, (_, i) => (
                        <div
                          key={`g${i}`}
                          style={{ width: cell, height: cell }}
                          className="flex items-center justify-center opacity-40"
                        >
                          <SeatGlyph cell={row.cells[grid.columns - 1]} size={cell} />
                        </div>
                      ))}
                  </div>
                </div>
              ))}
              {ghostRows > 0 &&
                Array.from({ length: ghostRows }, (_, i) => (
                  <div
                    key={`gr${i}`}
                    className="flex items-center opacity-40"
                    style={{ marginTop: 2 }}
                    aria-hidden
                  >
                    <span className="text-house-ink-3 w-12 shrink-0 pr-2 font-mono text-[11px]">
                      {ROW_LETTERS[grid.rows.length + i]}
                    </span>
                    {grid.rows[grid.rows.length - 1].cells.map((x, c) => (
                      <div
                        key={c}
                        style={{ width: cell, height: cell }}
                        className="flex items-center justify-center"
                      >
                        {!grid.aisles.includes(c) && <SeatGlyph cell={x} size={cell} />}
                      </div>
                    ))}
                  </div>
                ))}
              {ghostRows < 0 && (
                <div
                  aria-hidden
                  className="border-exit bg-exit/15 pointer-events-none absolute inset-x-0 bottom-0 ml-12 border-t"
                  style={{ height: -ghostRows * (cell + 2) }}
                />
              )}
              {ghostCols < 0 && (
                <div
                  aria-hidden
                  className="border-exit bg-exit/15 pointer-events-none absolute inset-y-0 right-0 border-l"
                  style={{ width: -ghostCols * cell }}
                />
              )}
              {canWrite && (
                <button
                  type="button"
                  aria-label="Drag sideways to add or remove columns. Arrow keys work too."
                  onKeyDown={(e) =>
                    (e.key === "ArrowRight" || e.key === "ArrowLeft") &&
                    (e.preventDefault(), resize("cols", e.key === "ArrowRight" ? 1 : -1))
                  }
                  {...handle("cols")}
                  className="text-house-ink-3 hover:text-house-ink focus-visible:outline-house-ink absolute top-0 -right-5 flex h-full w-4 cursor-ew-resize touch-none items-center justify-center transition-colors"
                >
                  <span className="h-10 w-1 border-x border-current" />
                </button>
              )}
            </div>
            {canWrite && (
              <button
                type="button"
                aria-label="Drag down to add rows, up to remove. Arrow keys work too."
                onKeyDown={(e) =>
                  (e.key === "ArrowDown" || e.key === "ArrowUp") &&
                  (e.preventDefault(), resize("rows", e.key === "ArrowDown" ? 1 : -1))
                }
                {...handle("rows")}
                className="border-house-3 text-house-ink-3 hover:border-house-ink-3 hover:text-house-ink focus-visible:outline-house-ink mt-3 ml-12 flex h-8 cursor-ns-resize touch-none items-center justify-center gap-3 border border-dashed transition-colors"
                style={{ width }}
              >
                <span className="h-1 w-10 border-y border-current" />
                <span className="micro">
                  {drag?.axis === "rows"
                    ? `${ghostRows >= 0 ? "+" : ""}${ghostRows} rows`
                    : drag?.axis === "cols"
                      ? `${ghostCols >= 0 ? "+" : ""}${ghostCols} columns`
                      : "Drag to add rows"}
                </span>
              </button>
            )}
          </div>
        </div>
        <p className={cx("text-ink-3 text-[13px]", !canWrite && "hidden")}>
          Paint by clicking or dragging across seats. Click a tick above a column to make it an
          aisle, a row letter to add a walkway before it. <Kbd>1</Kbd>–<Kbd>7</Kbd> pick tools,{" "}
          <Kbd>⌘Z</Kbd> undoes, arrows and <Kbd>Space</Kbd> paint from the keyboard.
        </p>
      </div>

      <aside className="flex flex-col gap-6 xl:sticky xl:top-8 xl:self-start">
        <div className="border-rule border p-4">
          <p className="micro text-ink-3">Bookable seats</p>
          <p className="mt-2 font-mono text-[44px] leading-none tabular-nums">{capacity}</p>
          <p className="micro text-ink-3 mt-2">
            {grid.rows.length} rows · {grid.columns} columns · v{version}
            {dirty && <span className="text-caution"> · unsaved</span>}
          </p>
          <ul className="mt-5 flex flex-col">
            {TOOLS.filter((t) => t.id !== "eraser").map((t) => (
              <li
                key={t.id}
                className="border-rule flex items-center justify-between border-t py-2 text-[14px]"
              >
                <span className="flex items-center gap-2.5">
                  <span className="bg-house grid size-5 place-items-center">
                    <ToolSwatch tool={t.id} />
                  </span>
                  {t.label}
                </span>
                <span className="font-mono tabular-nums">{counts[t.id] ?? 0}</span>
              </li>
            ))}
          </ul>
        </div>
        {booked.length > 0 && (
          <p
            className={cx(
              "border-l-2 pl-3 text-[13px]",
              lockedLost.length ? "border-exit text-exit-ink" : "border-rule-strong text-ink-2",
            )}
          >
            {lockedLost.length
              ? `${lockedLost.slice(0, 5).join(", ")}${lockedLost.length > 5 ? "…" : ""} ${lockedLost.length === 1 ? "is" : "are"} booked for upcoming shows. Put ${lockedLost.length === 1 ? "it" : "them"} back before saving.`
              : `${booked.length} seats are booked for upcoming shows. They must stay in the plan and bookable.`}
          </p>
        )}
        {canWrite ? (
          <div className="flex flex-col gap-2">
            <Btn
              variant={dirty ? "accent" : "outline"}
              disabled={!dirty || pending || !!lockedLost.length}
              onClick={() =>
                run(() => saveLayout({ screenId, expectedVersion: version, layout: out }), {
                  success: "Layout saved. The site sells from it now.",
                  onOk: (d) => {
                    setVersion((d as { version: number }).version);
                    setSaved(grid);
                  },
                })
              }
            >
              {pending ? "Saving…" : dirty ? "Save layout" : "Saved"}
            </Btn>
            <Btn variant="ghost" disabled={!dirty || pending} onClick={() => commit(saved)}>
              Discard changes
            </Btn>
          </div>
        ) : (
          <p className="text-ink-3 text-[13px]">
            Read only. Only a manager of this cinema or a super admin can change the plan.
          </p>
        )}
      </aside>
    </div>
  );
}

function SeatGlyph({ cell, size }: { cell: Cell; size: number }) {
  const s = Math.max(6, size - 6);
  if (!cell) return <span className="bg-house-3 size-[3px] rounded-full" />;
  const color = STROKE[cell.category];
  return (
    <svg width={s} height={s} viewBox="0 0 20 20" aria-hidden>
      <rect
        x="1.5"
        y="1.5"
        width="17"
        height="17"
        rx="4"
        ry="4"
        fill={cell.blocked ? "none" : "#1A1917"}
        stroke={cell.blocked ? "#5A5852" : color}
        strokeWidth="1.8"
        strokeDasharray={cell.category === "companion" ? "3 2.5" : undefined}
      />
      {!cell.blocked && (
        <line x1="5" x2="15" y1="15.5" y2="15.5" stroke={color} strokeWidth="1.4" opacity=".55" />
      )}
      {cell.blocked && <path d="M4 16L16 4" stroke="#5A5852" strokeWidth="1.6" />}
      {cell.category === "wheelchair" && !cell.blocked && (
        <g transform="translate(5 4) scale(0.5)" fill="none" stroke={color} strokeWidth="2.4">
          <circle cx="9" cy="3" r="2.2" fill={color} stroke="none" />
          <path d="M9 7v8h7l3 6M14 11H9" />
          <path d="M6 12a6 6 0 1 0 8.5 7" />
        </g>
      )}
      {cell.paired && !cell.blocked && <circle cx="10" cy="7" r="1.6" fill={color} />}
    </svg>
  );
}

function ToolSwatch({ tool }: { tool: Tool }) {
  if (tool === "eraser")
    return <span aria-hidden className="size-3 rounded-full border border-dashed border-current" />;
  if (tool === "blocked")
    return (
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
        <rect
          x="0.75"
          y="0.75"
          width="10.5"
          height="10.5"
          rx="2.5"
          fill="none"
          stroke="#9C988F"
          strokeWidth="1.2"
        />
        <path d="M2 10L10 2" stroke="#9C988F" strokeWidth="1.2" />
      </svg>
    );
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
      <rect
        x="0.75"
        y="0.75"
        width="10.5"
        height="10.5"
        rx="2.5"
        fill="#1A1917"
        stroke={STROKE[tool]}
        strokeWidth="1.4"
        strokeDasharray={tool === "companion" ? "2 1.5" : undefined}
      />
    </svg>
  );
}
