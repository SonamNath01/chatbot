"use client";
import Link from "next/link";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { saveScreen } from "@/app/admin/(panel)/cinemas/actions";
import type { ScreenLayout } from "@/lib/types";
import { LayoutThumb } from "./cinema-layout-thumb";
import { Badge, Btn, Checkbox, Field, Input, cx } from "./ui";
import { useAction } from "./use-action";

const FORMATS = ["2d", "3d", "vistara", "rumble", "laser"] as const;
type Format = (typeof FORMATS)[number];

export interface ScreenRow {
  id: string;
  name: string;
  number: number;
  formats: Format[];
  isPremium: boolean;
  active: boolean;
  capacity: number;
  layoutVersion: number;
  layout: ScreenLayout;
  upcoming: number;
}

export function CinemaScreens({
  cinemaId,
  screens,
  canWrite,
}: {
  cinemaId: string;
  screens: ScreenRow[];
  canWrite: boolean;
}) {
  const [editing, setEditing] = useState<ScreenRow | "new" | null>(null);
  return (
    <>
      <ul className="border-rule grid border-t border-l sm:grid-cols-2 xl:grid-cols-3">
        {screens.map((s) => (
          <li
            key={s.id}
            className={cx(
              "border-rule bg-paper flex flex-col border-r border-b",
              !s.active && "text-ink-3",
            )}
          >
            <Link
              href={`/admin/cinemas/${cinemaId}/screens/${s.id}`}
              className="group bg-house hover:bg-house-2 focus-visible:outline-house-ink block p-4 transition-colors"
              aria-label={`Edit the seat layout of ${s.name}`}
            >
              <LayoutThumb
                layout={s.layout}
                className="h-28 w-full transition-transform duration-300 ease-out group-hover:scale-[1.03]"
              />
              <span className="micro text-house-ink-3 mt-3 flex justify-between">
                <span>Seat layout · v{s.layoutVersion}</span>
                <span className="text-house-ink transition-transform group-hover:translate-x-0.5">
                  Edit →
                </span>
              </span>
            </Link>
            <div className="flex flex-1 items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-ink-3 font-mono text-[11px] tabular-nums">
                  SCREEN {String(s.number).padStart(2, "0")}
                </p>
                <p className="font-display text-[26px] leading-tight">{s.name}</p>
                <p className="text-ink-2 mt-1 text-[13px]">
                  <span className="font-mono tabular-nums">{s.capacity}</span> seats ·{" "}
                  <span className="font-mono tabular-nums">{s.upcoming}</span> upcoming shows
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {s.formats.map((f) => (
                    <Badge key={f}>{f}</Badge>
                  ))}
                  {s.isPremium && <Badge tone="caution">Premium</Badge>}
                  {!s.active && <Badge tone="exit">Off</Badge>}
                </div>
              </div>
              {canWrite && (
                <Btn
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditing(s)}
                  aria-label={`Edit ${s.name} details`}
                >
                  Details
                </Btn>
              )}
            </div>
          </li>
        ))}
        {canWrite && (
          <li className="border-rule bg-paper border-r border-b">
            <button
              type="button"
              onClick={() => setEditing("new")}
              className="group text-ink-2 hover:bg-paper-2 hover:text-ink flex size-full min-h-56 flex-col items-center justify-center gap-3 transition-colors"
            >
              <svg
                width="56"
                height="36"
                viewBox="0 0 56 36"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
                aria-hidden
                className="transition-transform duration-300 group-hover:-translate-y-0.5"
              >
                <path d="M4 6 Q28 0 52 6" />
                {[0, 1, 2].map((r) =>
                  [0, 1, 2, 3, 4].map((c) => (
                    <rect
                      key={`${r}${c}`}
                      x={12 + c * 7}
                      y={14 + r * 7}
                      width="4"
                      height="4"
                      strokeDasharray={r === 2 ? "1.5 1.5" : undefined}
                    />
                  )),
                )}
              </svg>
              <span className="text-[14px] font-medium">Add a screen</span>
              <span className="micro text-ink-3">Starts with a 10-row plan</span>
            </button>
          </li>
        )}
      </ul>
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Add a screen" : "Screen details"}
        description={
          editing === "new"
            ? "It starts with a simple 10-row plan. Shape it in the layout editor next."
            : undefined
        }
      >
        {editing && (
          <ScreenForm
            key={editing === "new" ? "new" : editing.id}
            cinemaId={cinemaId}
            row={editing === "new" ? null : editing}
            nextNumber={Math.max(0, ...screens.map((s) => s.number)) + 1}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </>
  );
}

function ScreenForm({
  cinemaId,
  row,
  nextNumber,
  onDone,
}: {
  cinemaId: string;
  row: ScreenRow | null;
  nextNumber: number;
  onDone: () => void;
}) {
  const { pending, run, fields } = useAction();
  const [formats, setFormats] = useState<Format[]>(row?.formats ?? ["2d"]);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(
          () =>
            saveScreen({
              id: row?.id,
              cinemaId,
              name: String(fd.get("name")),
              number: Number(fd.get("number")),
              formats,
              isPremium: fd.get("premium") === "on",
              active: row ? fd.get("active") === "on" : true,
            }),
          { success: row ? "Screen saved." : "Screen added.", onOk: onDone },
        );
      }}
    >
      <div className="grid grid-cols-[1fr_96px] gap-4">
        <Field label="Name" htmlFor="sc-name" error={fields.name}>
          <Input
            id="sc-name"
            name="name"
            defaultValue={row?.name ?? `Screen ${nextNumber}`}
            required
          />
        </Field>
        <Field label="Number" htmlFor="sc-num" error={fields.number}>
          <Input
            id="sc-num"
            name="number"
            type="number"
            min={1}
            max={30}
            defaultValue={row?.number ?? nextNumber}
            required
            className="font-mono"
          />
        </Field>
      </div>
      <fieldset>
        <legend className="micro text-ink-2 mb-2">Formats</legend>
        <div className="flex flex-wrap gap-2">
          {FORMATS.map((f) => {
            const on = formats.includes(f);
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                onClick={() => setFormats(on ? formats.filter((x) => x !== f) : [...formats, f])}
                className={cx(
                  "micro min-h-10 rounded-xs border px-3 transition-colors active:scale-[0.97]",
                  on
                    ? "border-ink bg-ink text-paper"
                    : "border-rule-strong text-ink-2 hover:border-ink",
                )}
              >
                {f}
              </button>
            );
          })}
        </div>
        {fields.formats && <p className="text-exit-ink mt-1 text-[12px]">{fields.formats}</p>}
      </fieldset>
      <div className="flex flex-wrap gap-6">
        <Checkbox name="premium" label="Premium hall" defaultChecked={row?.isPremium} />
        {row && <Checkbox name="active" label="In service" defaultChecked={row.active} />}
      </div>
      <div className="border-rule mt-2 flex justify-end gap-2 border-t pt-4">
        <Btn variant="ghost" onClick={onDone}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : row ? "Save screen" : "Add screen"}
        </Btn>
      </div>
    </form>
  );
}
