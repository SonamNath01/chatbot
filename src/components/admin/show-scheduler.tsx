"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { Dialog } from "@/components/ui/dialog";
import {
  cancelShow,
  createBulk,
  createShow,
  deleteShow,
  previewBulk,
  updateShow,
  type BulkPreviewRow,
} from "@/app/admin/(panel)/shows/actions";
import {
  clashingIds,
  overlaps,
  parseTimes,
  showEndsAt,
  TURNAROUND_MIN,
} from "@/lib/admin/schedule";
import { fromIST, fmtIST } from "@/lib/time";
import type { FilmFormat } from "@/lib/types";
import { Badge, Btn, Field, Input, Select, Textarea, cx } from "./ui";
import { useAction } from "./use-action";

export interface SchedFilm {
  id: string;
  title: string;
  runtimeMin: number;
  languages: string[];
  formats: FilmFormat[];
  ground: string;
  status: string;
}
export interface SchedScreen {
  id: string;
  name: string;
  number: number;
  formats: FilmFormat[];
  capacity: number;
  isPremium: boolean;
}
export interface SchedShow {
  id: string;
  filmId: string;
  screenId: string;
  startsAt: string;
  endsAt: string;
  language: string;
  format: FilmFormat;
  status: string;
  sold: number;
  bookings: number;
}

/** The business day runs 06:00 to 06:00; the axis shows 08:00 to 02:00 unless a show falls outside it. */
const AXIS = { start: 8, end: 26, min: 6, max: 30 };
const ROW_H = 76;
const SNAP = 5;

interface Props {
  date: string;
  today: string;
  days: { key: string; count: number }[];
  cinemas: { id: string; name: string }[];
  cinemaId: string;
  pinned: boolean;
  screens: SchedScreen[];
  films: SchedFilm[];
  shows: SchedShow[];
  canWrite: boolean;
}

type Draft = { mode: "new"; screenId: string; time: string } | { mode: "edit"; show: SchedShow };

export function ShowScheduler(p: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [bulk, setBulk] = useState(false);
  const go = (patch: Record<string, string>) => {
    const q = new URLSearchParams(params);
    Object.entries(patch).forEach(([k, v]) => q.set(k, v));
    start(() => router.replace(`${pathname}?${q}`, { scroll: false }));
  };
  const filmById = useMemo(() => new Map(p.films.map((f) => [f.id, f])), [p.films]);
  const live = p.shows.filter((s) => s.status === "scheduled");
  const clashes = useMemo(
    () =>
      clashingIds(
        live.map((s) => ({
          id: s.id,
          screenId: s.screenId,
          startsAt: new Date(s.startsAt),
          endsAt: new Date(s.endsAt),
        })),
      ),
    [live],
  );

  return (
    <div className={cx("mt-6 flex flex-col gap-5 transition-opacity", pending && "opacity-70")}>
      <div className="flex flex-wrap items-center gap-2">
        {!p.pinned && (
          <div className="w-60">
            <label htmlFor="sched-cinema" className="sr-only">
              Cinema
            </label>
            <Select
              id="sched-cinema"
              value={p.cinemaId}
              onChange={(e) => go({ cinema: e.target.value })}
            >
              {p.cinemas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        )}
        <label htmlFor="sched-date" className="sr-only">
          Date
        </label>
        <input
          id="sched-date"
          type="date"
          value={p.date}
          onChange={(e) => e.target.value && go({ d: e.target.value })}
          className="border-rule-strong hover:border-ink-3 focus:border-ink min-h-10 rounded-xs border px-3 font-mono text-[13px] focus:outline-none"
        />
        {p.canWrite && (
          <div className="ml-auto flex gap-2">
            <Btn onClick={() => setBulk(true)}>Bulk schedule</Btn>
            <Btn
              variant="primary"
              onClick={() =>
                setDraft({ mode: "new", screenId: p.screens[0]?.id ?? "", time: "18:00" })
              }
              disabled={!p.screens.length}
            >
              New show
            </Btn>
          </div>
        )}
      </div>

      <nav aria-label="Pick a day" className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
        <ol className="border-rule flex min-w-max border-t border-l">
          {p.days.map((d) => {
            const at = fromIST(d.key, "12:00");
            const active = d.key === p.date;
            return (
              <li key={d.key}>
                <button
                  type="button"
                  onClick={() => go({ d: d.key })}
                  aria-current={active ? "date" : undefined}
                  className={cx(
                    "border-rule flex w-[4.5rem] flex-col items-start gap-0.5 border-r border-b px-3 py-2 text-left transition-colors",
                    active ? "bg-ink text-paper" : "hover:bg-paper-2",
                  )}
                >
                  <span className={cx("micro", active ? "text-paper/70" : "text-ink-3")}>
                    {d.key === p.today ? "Today" : fmtIST(at, "EEE")}
                  </span>
                  <span className="font-display text-[22px] leading-none">{fmtIST(at, "d")}</span>
                  <span
                    className={cx(
                      "font-mono text-[10px] tabular-nums",
                      active ? "text-paper/70" : "text-ink-3",
                    )}
                  >
                    {d.count} shows
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[28px] leading-none">
          {fmtIST(fromIST(p.date, "12:00"), "EEEE d MMMM")}
        </h2>
        <p className="text-ink-3 flex flex-wrap items-center gap-3 text-[12px]">
          <span>
            {live.length} shows · {p.screens.length} screens
          </span>
          {clashes.size > 0 ? (
            <Badge tone="exit">{clashes.size} clashing</Badge>
          ) : (
            <Badge tone="go">No clashes</Badge>
          )}
          <span className="hidden items-center gap-1.5 md:inline-flex">
            <span
              className="border-rule-strong h-3 w-5 border"
              style={{ backgroundImage: HATCH }}
            />{" "}
            {TURNAROUND_MIN} min clean
          </span>
        </p>
      </div>

      {p.screens.length ? (
        <Gantt
          screens={p.screens}
          shows={p.shows}
          films={filmById}
          clashes={clashes}
          date={p.date}
          canWrite={p.canWrite}
          onNew={(screenId, time) => setDraft({ mode: "new", screenId, time })}
          onOpen={(show) => setDraft({ mode: "edit", show })}
        />
      ) : (
        <p className="border-rule text-ink-3 border py-16 text-center">
          This cinema has no active screens.
        </p>
      )}

      <Dialog
        open={!!draft}
        onClose={() => setDraft(null)}
        title={draft?.mode === "edit" ? "Show" : "New show"}
        className="max-h-[92dvh] overflow-y-auto md:max-w-lg!"
      >
        {draft && (
          <ShowForm
            key={draft.mode === "edit" ? draft.show.id : `${draft.screenId}${draft.time}`}
            draft={draft}
            {...p}
            filmById={filmById}
            onDone={() => setDraft(null)}
          />
        )}
      </Dialog>
      <Dialog
        open={bulk}
        onClose={() => setBulk(false)}
        title="Bulk schedule"
        description="Every day this week at 10:00, 13:30, 17:00 and 21:00, on one screen or several. Clashes are skipped, never double-booked."
        className="max-h-[92dvh] overflow-y-auto md:max-w-3xl!"
      >
        {bulk && <BulkForm {...p} onDone={() => setBulk(false)} />}
      </Dialog>
    </div>
  );
}

const HATCH = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='6' height='6'%3E%3Cpath d='M-1 7L7-1' stroke='%23111110' stroke-opacity='.18'/%3E%3C/svg%3E")`;

function Gantt({
  screens,
  shows,
  films,
  clashes,
  date,
  canWrite,
  onNew,
  onOpen,
}: {
  screens: SchedScreen[];
  shows: SchedShow[];
  films: Map<string, SchedFilm>;
  clashes: Set<string>;
  date: string;
  canWrite: boolean;
  onNew: (screenId: string, time: string) => void;
  onOpen: (s: SchedShow) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(1100);
  const [ghost, setGhost] = useState<{ screenId: string; min: number } | null>(null);
  const [now, setNow] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    const tick = () => setNow(Date.now());
    const raf = requestAnimationFrame(tick);
    const t = setInterval(tick, 30_000);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      clearInterval(t);
    };
  }, []);
  const labelW = width < 640 ? 88 : 168;
  const day0 = fromIST(date, "00:00").getTime();
  const hourOf = (iso: string) => (new Date(iso).getTime() - day0) / 3_600_000;
  const AXIS_START = Math.max(
    AXIS.min,
    Math.min(AXIS.start, ...shows.map((s) => Math.floor(hourOf(s.startsAt)))),
  );
  const AXIS_HOURS =
    Math.min(AXIS.max, Math.max(AXIS.end, ...shows.map((s) => Math.ceil(hourOf(s.endsAt))))) -
    AXIS_START;
  const hourW = Math.max(64, (width - labelW) / AXIS_HOURS);
  const trackW = hourW * AXIS_HOURS;
  const origin = fromIST(date, `${String(AXIS_START).padStart(2, "0")}:00`).getTime();
  const x = (t: number) => ((t - origin) / 3_600_000) * hourW;
  const nowX = now != null ? x(now) : -1;
  const minToTime = (m: number) => {
    const total = AXIS_START * 60 + m;
    return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };

  return (
    <div ref={wrap} className="border-rule relative border">
      <div className="overflow-x-auto overscroll-x-contain">
        <div style={{ width: labelW + trackW }} className="relative">
          <div className="border-rule bg-paper sticky top-0 z-[2] flex h-8 border-b">
            <div
              style={{ width: labelW }}
              className="border-rule bg-paper sticky left-0 z-[3] shrink-0 border-r"
            />
            <div className="relative" style={{ width: trackW }}>
              {Array.from({ length: AXIS_HOURS }, (_, h) => (
                <span
                  key={h}
                  className="text-ink-3 absolute top-0 flex h-full items-end pb-1.5 pl-1.5 font-mono text-[10px] tabular-nums"
                  style={{ left: h * hourW }}
                >
                  <span className="bg-rule absolute top-0 bottom-0 left-0 w-px" />
                  {String((AXIS_START + h) % 24).padStart(2, "0")}
                </span>
              ))}
            </div>
          </div>
          {screens.map((sc) => {
            const row = shows.filter((s) => s.screenId === sc.id);
            return (
              <div
                key={sc.id}
                className="group/row border-rule relative flex border-b last:border-b-0"
                style={{ height: ROW_H }}
              >
                <div
                  style={{ width: labelW }}
                  className="border-rule bg-paper sticky left-0 z-[1] flex shrink-0 flex-col justify-center gap-1 border-r px-3"
                >
                  <span className="truncate text-[14px] font-medium">{sc.name}</span>
                  <span className="micro text-ink-3 truncate">
                    {sc.formats.join(" · ")}
                    <span className="hidden sm:inline"> · {sc.capacity} seats</span>
                  </span>
                </div>
                <div
                  className={cx("relative", canWrite && "cursor-copy")}
                  style={{ width: trackW }}
                  onMouseMove={(e) => {
                    if (!canWrite || (e.target as HTMLElement).closest("button"))
                      return setGhost(null);
                    const rect = e.currentTarget.getBoundingClientRect();
                    const min = Math.round((((e.clientX - rect.left) / hourW) * 60) / SNAP) * SNAP;
                    setGhost({ screenId: sc.id, min });
                  }}
                  onMouseLeave={() => setGhost(null)}
                  onClick={(e) => {
                    if (!canWrite || (e.target as HTMLElement).closest("button")) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    onNew(
                      sc.id,
                      minToTime(Math.round((((e.clientX - rect.left) / hourW) * 60) / SNAP) * SNAP),
                    );
                  }}
                >
                  {Array.from({ length: AXIS_HOURS - 1 }, (_, h) => (
                    <span
                      key={h}
                      aria-hidden
                      className="bg-rule/70 absolute inset-y-0 w-px"
                      style={{ left: (h + 1) * hourW }}
                    />
                  ))}
                  {ghost?.screenId === sc.id && (
                    <span
                      aria-hidden
                      className="border-exit pointer-events-none absolute inset-y-1 z-[1] border-l border-dashed"
                      style={{ left: (ghost.min / 60) * hourW }}
                    >
                      <span className="bg-exit absolute top-0 left-1 px-1 font-mono text-[10px] text-white tabular-nums">
                        + {minToTime(ghost.min)}
                      </span>
                    </span>
                  )}
                  {row.map((s) => {
                    const f = films.get(s.filmId);
                    const start = new Date(s.startsAt).getTime();
                    const end = new Date(s.endsAt).getTime();
                    const left = x(start);
                    const w = Math.max(24, x(end) - left);
                    const clash = clashes.has(s.id);
                    const cancelled = s.status !== "scheduled";
                    const occ = sc.capacity ? s.sold / sc.capacity : 0;
                    return (
                      <div key={s.id}>
                        {!cancelled && (
                          <span
                            aria-hidden
                            className="absolute inset-y-2"
                            style={{
                              left: left + w,
                              width: (TURNAROUND_MIN / 60) * hourW,
                              backgroundImage: HATCH,
                            }}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => onOpen(s)}
                          aria-label={`${f?.title ?? "Show"} at ${fmtIST(s.startsAt, "HH:mm")} on ${sc.name}${clash ? ", clashes" : ""}${cancelled ? ", cancelled" : ""}`}
                          className={cx(
                            "bg-paper absolute inset-y-2 flex flex-col justify-between overflow-hidden border py-1.5 pr-2 pl-3 text-left transition-[box-shadow,transform,border-color] duration-150 hover:z-[2] hover:-translate-y-px hover:shadow-[var(--shadow-lift)] focus-visible:z-[2] active:translate-y-0",
                            clash
                              ? "border-exit border-[1.5px]"
                              : "border-rule-strong hover:border-ink",
                            cancelled && "opacity-45",
                          )}
                          style={{ left, width: w }}
                        >
                          <span
                            aria-hidden
                            className="absolute inset-y-0 left-0 w-[4px]"
                            style={{ background: f?.ground ?? "#111110" }}
                          />
                          <span
                            className={cx(
                              "truncate text-[13px] leading-tight font-medium",
                              cancelled && "line-through",
                            )}
                          >
                            {f?.title ?? "Unknown film"}
                          </span>
                          <span className="text-ink-3 flex items-center gap-1.5 truncate font-mono text-[10px] tabular-nums">
                            {fmtIST(s.startsAt, "HH:mm")}–{fmtIST(s.endsAt, "HH:mm")}
                            <span className="uppercase">
                              {s.format} · {s.language.slice(0, 2)}
                            </span>
                            {clash && <span className="text-exit">Clash</span>}
                          </span>
                          <span
                            aria-hidden
                            className="bg-paper-3 absolute right-0 bottom-0 left-[4px] h-[2px]"
                          >
                            <span
                              className={cx("block h-full", occ >= 0.8 ? "bg-exit" : "bg-ink")}
                              style={{ width: `${Math.min(100, occ * 100)}%` }}
                            />
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {nowX > 0 && nowX < trackW && (
            <span
              aria-hidden
              className="bg-exit pointer-events-none absolute top-0 bottom-0 z-[2] w-px"
              style={{ left: labelW + nowX }}
            >
              <span className="bg-exit absolute top-1 -translate-x-1/2 px-1 font-mono text-[10px] text-white">
                NOW
              </span>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function ShowForm({
  draft,
  screens,
  films,
  shows,
  date,
  filmById,
  onDone,
}: Props & { draft: Draft; filmById: Map<string, SchedFilm>; onDone: () => void }) {
  const { pending, run, fields } = useAction();
  const edit = draft.mode === "edit" ? draft.show : null;
  const playable = films
    .filter((f) => f.status !== "archived")
    .sort((a, b) => Number(a.status !== "now_showing") - Number(b.status !== "now_showing"));
  const [filmId, setFilmId] = useState(edit?.filmId ?? playable[0]?.id ?? "");
  const [screenId, setScreenId] = useState(
    edit?.screenId ?? (draft.mode === "new" ? draft.screenId : ""),
  );
  const [day, setDay] = useState(edit ? fmtIST(edit.startsAt, "yyyy-MM-dd") : date);
  const [time, setTime] = useState(
    edit ? fmtIST(edit.startsAt, "HH:mm") : draft.mode === "new" ? draft.time : "18:00",
  );
  const film = filmById.get(filmId);
  const screen = screens.find((s) => s.id === screenId);
  const formats = (film?.formats.length ? film.formats : (["2d"] as FilmFormat[])).filter(
    (f) => !screen || screen.formats.includes(f),
  );
  const [language, setLanguage] = useState(edit?.language ?? film?.languages[0] ?? "");
  const [format, setFormat] = useState<FilmFormat>(edit?.format ?? formats[0] ?? "2d");
  const [cancelling, setCancelling] = useState(false);

  const startsAt = /^\d{2}:\d{2}$/.test(time) && day ? fromIST(day, time) : null;
  const endsAt = startsAt && film ? showEndsAt(startsAt, film.runtimeMin) : null;
  const clash =
    startsAt && endsAt
      ? shows.find(
          (s) =>
            s.status === "scheduled" &&
            overlaps(
              { id: edit?.id, screenId, startsAt, endsAt },
              {
                id: s.id,
                screenId: s.screenId,
                startsAt: new Date(s.startsAt),
                endsAt: new Date(s.endsAt),
              },
            ),
        )
      : undefined;
  const locked = !!edit && edit.sold > 0;
  const cancelled = !!edit && edit.status !== "scheduled";

  if (cancelling && edit)
    return <CancelShow show={edit} onBack={() => setCancelling(false)} onDone={onDone} />;

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const v = { filmId, screenId, date: day, time, language, format };
        if (edit)
          run(() => updateShow({ ...v, id: edit.id }), { success: "Show updated.", onOk: onDone });
        else
          run(() => createShow(v), {
            success: "Show scheduled. It's on the site now.",
            onOk: onDone,
          });
      }}
    >
      {edit && (
        <div className="border-rule flex flex-wrap items-center gap-2 border-b pb-4 text-[13px]">
          {cancelled ? (
            <Badge tone="exit">Cancelled</Badge>
          ) : (
            <Badge tone={edit.sold ? "go" : "neutral"}>{edit.sold} seats sold</Badge>
          )}
          <span className="text-ink-3">{edit.bookings} bookings</span>
          <Link
            href={`/admin/bookings?show=${edit.id}`}
            className="text-ink-2 decoration-rule-strong hover:text-ink ml-auto underline underline-offset-4"
          >
            View bookings
          </Link>
        </div>
      )}
      {locked && !cancelled && (
        <p className="bg-paper-2 text-ink-2 px-3 py-2 text-[13px]">
          Seats are sold, so the film, screen and time are locked. To move it, cancel the show;
          everyone is refunded in full.
        </p>
      )}
      <fieldset disabled={locked || cancelled || pending} className="flex flex-col gap-4">
        <Field label="Film" htmlFor="sf-film" error={fields.filmId}>
          <Select
            id="sf-film"
            value={filmId}
            onChange={(e) => {
              const f = filmById.get(e.target.value);
              setFilmId(e.target.value);
              setLanguage(f?.languages[0] ?? "");
              setFormat(
                (f?.formats ?? []).find((x) => !screen || screen.formats.includes(x)) ?? "2d",
              );
            }}
          >
            {playable.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title} · {f.runtimeMin} min{f.status === "coming_soon" ? " · coming soon" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Screen"
            htmlFor="sf-screen"
            error={fields.screenId}
            className="sm:col-span-2"
          >
            <Select id="sf-screen" value={screenId} onChange={(e) => setScreenId(e.target.value)}>
              {screens.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {s.formats.join("/").toUpperCase()}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Date" htmlFor="sf-date" error={fields.date}>
            <Input
              id="sf-date"
              type="date"
              value={day}
              onChange={(e) => setDay(e.target.value)}
              className="font-mono text-[13px]"
            />
          </Field>
          <Field label="Starts" htmlFor="sf-time" error={fields.time}>
            <Input
              id="sf-time"
              type="time"
              step={300}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="font-mono text-[13px]"
            />
          </Field>
          <Field label="Language" htmlFor="sf-lang" error={fields.language}>
            <Select id="sf-lang" value={language} onChange={(e) => setLanguage(e.target.value)}>
              {(film?.languages ?? []).map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </Field>
          <Field
            label="Format"
            htmlFor="sf-format"
            error={fields.format}
            hint={
              formats.length ? undefined : "This screen can't play any format this film comes in."
            }
          >
            <Select
              id="sf-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as FilmFormat)}
            >
              {formats.map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </fieldset>
      {startsAt && endsAt && (
        <p
          className={cx(
            "flex flex-wrap items-center gap-x-3 gap-y-1 border px-3 py-2 font-mono text-[12px] tabular-nums",
            clash ? "border-exit/40 bg-exit-wash text-exit-ink" : "border-rule text-ink-2",
          )}
          role="status"
        >
          <span>
            {fmtIST(startsAt, "HH:mm")} → {fmtIST(endsAt, "HH:mm")}
          </span>
          <span className="text-ink-3">
            film + 25 min ads & interval + {TURNAROUND_MIN} min clean
          </span>
          {clash && (
            <span className="basis-full font-sans text-[13px]">
              Clashes with {filmById.get(clash.filmId)?.title ?? "a show"} at{" "}
              {fmtIST(clash.startsAt, "HH:mm")}.
            </span>
          )}
        </p>
      )}
      <div className="border-rule mt-1 flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        {edit && !cancelled && (
          <Btn variant="danger" className="mr-auto" onClick={() => setCancelling(true)}>
            {edit.bookings ? "Cancel show" : "Remove show"}
          </Btn>
        )}
        <Btn variant="ghost" onClick={onDone}>
          Close
        </Btn>
        {!locked && !cancelled && (
          <Btn type="submit" variant="primary" disabled={pending || !!clash || !formats.length}>
            {pending ? "Saving…" : edit ? "Save show" : "Schedule show"}
          </Btn>
        )}
      </div>
    </form>
  );
}

function CancelShow({
  show,
  onBack,
  onDone,
}: {
  show: SchedShow;
  onBack: () => void;
  onDone: () => void;
}) {
  const { pending, run, fields } = useAction();
  const [reason, setReason] = useState("");
  if (!show.bookings)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-ink-2 text-[15px]">
          Nobody has booked this show, so it can be removed outright. It disappears from the site
          straight away.
        </p>
        <div className="border-rule flex justify-end gap-2 border-t pt-4">
          <Btn variant="ghost" onClick={onBack}>
            Keep it
          </Btn>
          <Btn
            variant="accent"
            disabled={pending}
            onClick={() =>
              run(() => deleteShow({ id: show.id }), { success: "Show removed.", onOk: onDone })
            }
          >
            {pending ? "Removing…" : "Remove show"}
          </Btn>
        </div>
      </div>
    );
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => cancelShow({ id: show.id, reason }), {
          success: "Show cancelled. Every paid booking is being refunded in full.",
          onOk: onDone,
        });
      }}
    >
      <p className="text-ink-2 text-[15px]">
        <strong className="text-ink font-medium">{show.bookings} bookings</strong> ({show.sold}{" "}
        seats) will be cancelled and refunded in full, whatever the policy says. Customers keep
        their booking pages with a void stamp.
      </p>
      <Field label="Reason customers will see" htmlFor="cs-reason" error={fields.reason}>
        <Textarea
          id="cs-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Projector fault in Screen 2"
          required
          minLength={3}
          maxLength={200}
        />
      </Field>
      <div className="border-rule flex justify-end gap-2 border-t pt-4">
        <Btn variant="ghost" onClick={onBack}>
          Keep the show
        </Btn>
        <Btn type="submit" variant="accent" disabled={pending || reason.trim().length < 3}>
          {pending ? "Cancelling…" : "Cancel and refund all"}
        </Btn>
      </div>
    </form>
  );
}

const WEEK = [
  [1, "M"],
  [2, "T"],
  [3, "W"],
  [4, "T"],
  [5, "F"],
  [6, "S"],
  [0, "S"],
] as const;
const WEEK_NAME = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function BulkForm({ films, screens, date, onDone }: Props & { onDone: () => void }) {
  const { pending, run, fields } = useAction();
  const playable = films
    .filter((f) => f.status !== "archived")
    .sort((a, b) => Number(a.status !== "now_showing") - Number(b.status !== "now_showing"));
  const [filmId, setFilmId] = useState(playable[0]?.id ?? "");
  const film = playable.find((f) => f.id === filmId);
  const fits = (f: SchedFilm | undefined, sc: SchedScreen) =>
    !f?.formats.length || f.formats.some((x) => sc.formats.includes(x));
  const [screenIds, setScreenIds] = useState<string[]>(() =>
    screens
      .filter((sc) => fits(film, sc))
      .slice(0, 1)
      .map((sc) => sc.id),
  );
  const [from, setFrom] = useState(date);
  const [to, setTo] = useState(() =>
    fmtIST(new Date(fromIST(date, "12:00").getTime() + 6 * 86400000), "yyyy-MM-dd"),
  );
  const [days, setDays] = useState<number[]>([]);
  const [times, setTimes] = useState("10:00, 13:30, 17:00, 21:00");
  const [language, setLanguage] = useState(film?.languages[0] ?? "");
  const chosen = screens.filter((s) => screenIds.includes(s.id));
  const formats = (film?.formats.length ? film.formats : (["2d"] as FilmFormat[])).filter((f) =>
    chosen.every((s) => s.formats.includes(f)),
  );
  const [format, setFormat] = useState<FilmFormat>(formats[0] ?? "2d");
  const [preview, setPreview] = useState<{ rows: BulkPreviewRow[]; past: number } | null>(null);
  const parsed = parseTimes(times);
  const input = {
    filmId,
    screenIds,
    from,
    to,
    days,
    times,
    language,
    format: formats.includes(format) ? format : (formats[0] ?? "2d"),
  };
  const ok = preview?.rows.filter((r) => !r.clash).length ?? 0;
  const touch =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPreview(null);
    };

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!preview)
          run(() => previewBulk(input), { refresh: false, onOk: (d) => d && setPreview(d) });
        else
          run(() => createBulk(input), {
            onOk: (d) => d && onDone(),
            success: `${ok} shows scheduled.`,
          });
      }}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Film" htmlFor="bk-film" error={fields.filmId}>
          <Select
            id="bk-film"
            value={filmId}
            onChange={(e) => {
              const f = playable.find((x) => x.id === e.target.value);
              touch(setFilmId)(e.target.value);
              const ok = screenIds.filter((id) =>
                fits(
                  f,
                  screens.find((sc) => sc.id === id)!,
                ),
              );
              setScreenIds(
                ok.length
                  ? ok
                  : screens
                      .filter((sc) => fits(f, sc))
                      .slice(0, 1)
                      .map((sc) => sc.id),
              );
              setLanguage(f?.languages[0] ?? "");
            }}
          >
            {playable.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title} · {f.runtimeMin} min
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Language" htmlFor="bk-lang" error={fields.language}>
            <Select
              id="bk-lang"
              value={language}
              onChange={(e) => touch(setLanguage)(e.target.value)}
            >
              {(film?.languages ?? []).map((l) => (
                <option key={l}>{l}</option>
              ))}
            </Select>
          </Field>
          <Field label="Format" htmlFor="bk-format" error={fields.format}>
            <Select
              id="bk-format"
              value={input.format}
              onChange={(e) => touch(setFormat)(e.target.value as FilmFormat)}
              disabled={!formats.length}
            >
              {formats.map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>

      <fieldset>
        <legend className="micro text-ink-2 mb-2">Screens</legend>
        <div className="flex flex-wrap gap-2">
          {screens.map((s) => {
            const on = screenIds.includes(s.id);
            const plays = fits(film, s);
            return (
              <label
                key={s.id}
                className={cx(
                  "has-focus-visible:outline-ink inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xs border px-3 text-[13px] transition-colors has-focus-visible:outline-2",
                  on ? "border-ink bg-ink text-paper" : "border-rule-strong hover:border-ink",
                  !plays && "cursor-not-allowed opacity-40",
                )}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={on}
                  disabled={!plays}
                  onChange={() =>
                    touch(setScreenIds)(
                      on ? screenIds.filter((x) => x !== s.id) : [...screenIds, s.id],
                    )
                  }
                />
                {s.name}
                <span
                  className={cx(
                    "font-mono text-[10px] uppercase",
                    on ? "text-paper/70" : "text-ink-3",
                  )}
                >
                  {s.formats.join("/")}
                </span>
              </label>
            );
          })}
        </div>
        {fields.screenIds && <p className="text-exit-ink mt-1 text-[12px]">{fields.screenIds}</p>}
      </fieldset>

      <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto]">
        <Field label="From" htmlFor="bk-from" error={fields.from}>
          <Input
            id="bk-from"
            type="date"
            value={from}
            onChange={(e) => touch(setFrom)(e.target.value)}
            className="font-mono text-[13px]"
          />
        </Field>
        <Field label="Until" htmlFor="bk-to" error={fields.to}>
          <Input
            id="bk-to"
            type="date"
            value={to}
            min={from}
            onChange={(e) => touch(setTo)(e.target.value)}
            className="font-mono text-[13px]"
          />
        </Field>
        <fieldset>
          <legend className="micro text-ink-2 mb-1.5">
            Days {days.length ? "" : "· every day"}
          </legend>
          <div className="border-rule-strong flex h-10 border">
            {WEEK.map(([d, l]) => {
              const on = days.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  aria-label={WEEK_NAME[d]}
                  onClick={() => touch(setDays)(on ? days.filter((x) => x !== d) : [...days, d])}
                  className={cx(
                    "not-last:border-rule w-9 font-mono text-[12px] transition-colors not-last:border-r",
                    on ? "bg-ink text-paper" : "text-ink-2 hover:bg-paper-3",
                  )}
                >
                  {l}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      <Field
        label="Start times"
        htmlFor="bk-times"
        error={
          fields.times ??
          (parsed.invalid.length ? `Can't read ${parsed.invalid.join(", ")}` : undefined)
        }
        hint="Separate with commas. 24-hour or am/pm. Times after midnight count as the night before."
      >
        <Input
          id="bk-times"
          value={times}
          onChange={(e) => touch(setTimes)(e.target.value)}
          className="font-mono"
        />
      </Field>
      {parsed.times.length > 0 && film && (
        <ol className="-mt-2 flex flex-wrap gap-1.5" aria-label="Parsed times">
          {parsed.times.map((t) => (
            <li key={t} className="border-rule border px-2 py-1 font-mono text-[11px] tabular-nums">
              {t}
              <span className="text-ink-3">
                {" "}
                → {fmtIST(showEndsAt(fromIST("2026-01-01", t), film.runtimeMin), "HH:mm")}
              </span>
            </li>
          ))}
        </ol>
      )}

      {preview && <BulkPreview rows={preview.rows} past={preview.past} />}

      <div className="border-rule flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        {preview && (
          <p className="text-ink-2 mr-auto text-[13px]">
            <span className="text-ink font-mono tabular-nums">{ok}</span> to create
            {preview.rows.length - ok > 0 && (
              <>
                ,{" "}
                <span className="text-exit-ink font-mono tabular-nums">
                  {preview.rows.length - ok}
                </span>{" "}
                clashing will be skipped
              </>
            )}
          </p>
        )}
        <Btn variant="ghost" onClick={onDone}>
          Cancel
        </Btn>
        {preview ? (
          <>
            <Btn onClick={() => setPreview(null)}>Edit</Btn>
            <Btn type="submit" variant="primary" disabled={pending || !ok}>
              {pending ? "Scheduling…" : `Create ${ok} shows`}
            </Btn>
          </>
        ) : (
          <Btn
            type="submit"
            variant="primary"
            disabled={
              pending ||
              !screenIds.length ||
              !parsed.times.length ||
              !!parsed.invalid.length ||
              !formats.length
            }
          >
            {pending ? "Checking…" : "Preview schedule"}
          </Btn>
        )}
      </div>
    </form>
  );
}

function BulkPreview({ rows, past }: { rows: BulkPreviewRow[]; past: number }) {
  const days = [...new Set(rows.map((r) => r.businessDay))];
  const cols = [...new Set(rows.map((r) => `${r.screenName}|${r.time}`))];
  const at = new Map(rows.map((r) => [`${r.businessDay}|${r.screenName}|${r.time}`, r]));
  if (!rows.length)
    return (
      <p className="border-rule text-ink-3 border px-4 py-6 text-center text-[14px]">
        Those dates and times are all in the past.
      </p>
    );
  return (
    <div className="border-rule border">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[12px]">
          <thead>
            <tr>
              <th className="bg-paper text-ink-3 sticky left-0 px-3 py-2 text-left font-mono text-[10px] font-normal uppercase">
                Day
              </th>
              {cols.map((c) => {
                const [screen, time] = c.split("|");
                return (
                  <th key={c} className="px-2 py-2 text-left font-normal">
                    <span className="block font-mono text-[12px] tabular-nums">{time}</span>
                    <span className="text-ink-3 block truncate text-[10px]">{screen}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d} className="border-rule border-t">
                <th
                  scope="row"
                  className="bg-paper sticky left-0 px-3 py-2 text-left font-mono text-[11px] font-normal whitespace-nowrap"
                >
                  {fmtIST(fromIST(d, "12:00"), "EEE d MMM")}
                </th>
                {cols.map((c) => {
                  const r = at.get(`${d}|${c}`);
                  return (
                    <td key={c} className="px-2 py-1.5">
                      {!r ? (
                        <span className="text-ink-3">·</span>
                      ) : r.clash ? (
                        <span
                          title={`Clashes with ${r.clash}`}
                          className="text-exit-ink inline-flex items-center gap-1"
                        >
                          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                            <path d="M2 2l6 6M8 2L2 8" stroke="currentColor" strokeWidth="1.5" />
                          </svg>
                          <span className="sr-only">Clashes with </span>
                          <span className="max-w-28 truncate">{r.clash}</span>
                        </span>
                      ) : (
                        <span className="text-go inline-flex items-center gap-1">
                          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                            <path
                              d="M1.5 5.5l2.5 2.5 4.5-6"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                            />
                          </svg>
                          <span className="sr-only">Will be created</span>
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {past > 0 && (
        <p className="border-rule text-ink-3 border-t px-3 py-2 text-[12px]">
          {past} slots already in the past were left out.
        </p>
      )}
    </div>
  );
}
