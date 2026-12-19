"use client";
import { useMemo, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import {
  deletePriceRule,
  savePriceRule,
  setPriceRuleActive,
} from "@/app/admin/(panel)/pricing/actions";
import { DOW } from "@/lib/admin/format";
import { priceSeat, type PriceRuleLike } from "@/lib/booking/pricing";
import type { FilmFormat, SeatCategory } from "@/lib/types";
import { Switch } from "./pricing-switch";
import { Badge, Btn, EmptyState, Field, Input, Panel, Select, Table, cx } from "./ui";
import { useAction } from "./use-action";

export type Rule = PriceRuleLike & { id: string; name: string };
type Cinema = { id: string; name: string; shortCode: string };

const CATEGORIES = [
  {
    id: "classic",
    label: "Classic",
    note: "Wheelchair and companion spaces are charged at this rate.",
  },
  { id: "prime", label: "Prime", note: "Centre rows, best sightlines." },
  { id: "recliner", label: "Recliner", note: "Powered recliners, served at your seat." },
] as const;
export const FORMATS: { id: FilmFormat; label: string }[] = [
  { id: "2d", label: "2D" },
  { id: "3d", label: "3D" },
  { id: "vistara", label: "Vistara" },
  { id: "rumble", label: "Rumble" },
  { id: "laser", label: "Laser" },
];
const rupee = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const toMin = (t: string) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);

export function effect(r: Pick<Rule, "mode" | "amountPaise">) {
  if (r.mode === "set") return `= ${rupee(r.amountPaise)}`;
  if (r.mode === "add") return `${r.amountPaise < 0 ? "−" : "+"} ${rupee(Math.abs(r.amountPaise))}`;
  return `${r.amountPaise < 0 ? "−" : "+"} ${Math.abs(r.amountPaise) / 100}%`;
}

function scope(r: Rule, cinemas: Cinema[]) {
  const out: string[] = [];
  if (r.cinemaId) out.push(cinemas.find((c) => c.id === r.cinemaId)?.shortCode ?? "1 cinema");
  if (r.category) out.push(r.category);
  if (r.format) out.push(FORMATS.find((f) => f.id === r.format)?.label ?? r.format);
  if (r.daysOfWeek?.length)
    out.push(
      r.daysOfWeek.length === 7
        ? "every day"
        : [...r.daysOfWeek]
            .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
            .map((d) => DOW[d])
            .join(" "),
    );
  if (r.startMinute != null || r.endMinute != null)
    out.push(
      `${r.startMinute != null ? hhmm(r.startMinute) : "open"}–${r.endMinute != null ? hhmm(r.endMinute) : "close"}`,
    );
  return out.length ? out : ["Everywhere"];
}

export function PricingManager({
  rules,
  cinemas,
  canWrite,
  defaultCinemaId,
}: {
  rules: Rule[];
  cinemas: Cinema[];
  canWrite: boolean;
  defaultCinemaId: string;
}) {
  const [editing, setEditing] = useState<Rule | "new" | null>(null);
  const { run, pending } = useAction();
  return (
    <div className="mt-8 flex flex-col gap-8">
      <PriceBoard rules={rules} cinemas={cinemas} defaultCinemaId={defaultCinemaId} />
      <Panel
        title="Rules"
        meta={`${rules.filter((r) => r.active).length} of ${rules.length} on`}
        actions={
          canWrite ? (
            <Btn variant="primary" size="sm" onClick={() => setEditing("new")}>
              New rule
            </Btn>
          ) : (
            <Badge>Read only</Badge>
          )
        }
      >
        {rules.length ? (
          <Table>
            <thead>
              <tr>
                <th>Rule</th>
                <th>Applies to</th>
                <th className="text-right!">Effect</th>
                <th className="text-right!">Priority</th>
                <th>On</th>
                <th className="w-20">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rules.map((r) => (
                <tr key={r.id} className={cx(!r.active && "text-ink-3")}>
                  <td>
                    <p className="font-medium">{r.name}</p>
                    <p className="micro text-ink-3 mt-0.5">
                      {r.mode === "set"
                        ? "Base price"
                        : r.mode === "add"
                          ? "Surcharge"
                          : "Adjustment"}
                    </p>
                  </td>
                  <td>
                    <span className="flex flex-wrap gap-1">
                      {scope(r, cinemas).map((s) => (
                        <span
                          key={s}
                          className="border-rule text-ink-2 rounded-xs border px-1.5 py-0.5 font-mono text-[11px] uppercase"
                        >
                          {s}
                        </span>
                      ))}
                    </span>
                  </td>
                  <td
                    className={cx(
                      "text-right font-mono whitespace-nowrap tabular-nums",
                      r.mode !== "set" && r.amountPaise < 0 && "text-go",
                    )}
                  >
                    {effect(r)}
                  </td>
                  <td className="text-ink-2 text-right font-mono tabular-nums">{r.priority}</td>
                  <td>
                    <Switch
                      checked={r.active}
                      label={`${r.name} ${r.active ? "on" : "off"}`}
                      disabled={!canWrite || pending}
                      onClick={() =>
                        run(() => setPriceRuleActive(r.id, !r.active), {
                          success: r.active ? `${r.name} is off.` : `${r.name} is on.`,
                        })
                      }
                    />
                  </td>
                  <td className="text-right">
                    {canWrite && (
                      <Btn
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditing(r)}
                        aria-label={`Edit ${r.name}`}
                      >
                        Edit
                      </Btn>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : (
          <EmptyState
            title="No prices yet."
            body="Add a base price for each seat category first, then stack surcharges on top."
          />
        )}
      </Panel>
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "New price rule" : "Edit price rule"}
      >
        {editing && (
          <RuleForm
            key={editing === "new" ? "new" : editing.id}
            rule={editing === "new" ? null : editing}
            cinemas={cinemas}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </div>
  );
}

function PriceBoard({
  rules,
  cinemas,
  defaultCinemaId,
}: {
  rules: Rule[];
  cinemas: Cinema[];
  defaultCinemaId: string;
}) {
  const [cinemaId, setCinemaId] = useState(defaultCinemaId);
  const [format, setFormat] = useState<FilmFormat>("2d");
  const [day, setDay] = useState(6);
  const [time, setTime] = useState("21:00");
  const minuteOfDay = toMin(time) ?? 0;
  const board = useMemo(
    () =>
      CATEGORIES.map((c) => {
        const ctx = {
          cinemaId,
          category: c.id as SeatCategory,
          format,
          dayOfWeek: day,
          minuteOfDay,
        };
        const price = (rs: Rule[]) => {
          try {
            return priceSeat(rs, ctx);
          } catch {
            return null;
          }
        };
        const total = price(rules);
        const applied =
          total == null
            ? []
            : rules.filter((r) => r.active && price(rules.filter((x) => x !== r)) !== total);
        return { ...c, total, applied };
      }),
    [rules, cinemaId, format, day, minuteOfDay],
  );
  const cinema = cinemas.find((c) => c.id === cinemaId);
  return (
    <section
      aria-labelledby="board-title"
      className="border-rule grid border lg:grid-cols-[320px_minmax(0,1fr)]"
    >
      <div className="border-rule flex flex-col gap-4 border-b p-5 lg:border-r lg:border-b-0">
        <h2 id="board-title" className="font-display text-[28px] leading-none">
          Price board
        </h2>
        <p className="text-ink-3 text-[13px]">
          What a guest pays per seat, before offers and the convenience fee.
        </p>
        <Field label="Cinema" htmlFor="pb-cinema">
          <Select id="pb-cinema" value={cinemaId} onChange={(e) => setCinemaId(e.target.value)}>
            {cinemas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Format" htmlFor="pb-format">
            <Select
              id="pb-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as FilmFormat)}
            >
              {FORMATS.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Show time" htmlFor="pb-time">
            <Input
              id="pb-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="font-mono"
            />
          </Field>
        </div>
        <fieldset>
          <legend className="micro text-ink-2 mb-1.5">Day</legend>
          <DayPicker value={[day]} onChange={(d) => setDay(d[d.length - 1] ?? day)} single />
        </fieldset>
      </div>
      <div className="p-5 md:p-8">
        <p className="micro text-ink-3 flex flex-wrap gap-x-3" aria-live="polite">
          <span>{cinema?.shortCode}</span>
          <span aria-hidden>·</span>
          <span>{FORMATS.find((f) => f.id === format)?.label}</span>
          <span aria-hidden>·</span>
          <span>
            {DOW[day]} {time}
          </span>
        </p>
        <ul className="mt-4">
          {board.map((b) => (
            <li key={b.id} className="border-rule border-t py-4 first:border-t-0 md:py-5">
              <div className="flex items-baseline gap-3">
                <span className="font-display text-[30px] leading-none md:text-[40px]">
                  {b.label}
                </span>
                <span
                  aria-hidden
                  className="border-rule-strong mb-1.5 min-w-6 flex-1 border-b border-dotted"
                />
                <span className="font-mono text-[30px] leading-none tracking-[-0.02em] tabular-nums md:text-[40px]">
                  {b.total == null ? "—" : rupee(b.total)}
                </span>
              </div>
              <p className="text-ink-3 mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[12px]">
                {b.total == null ? (
                  <span className="text-exit-ink">
                    No base price matches. Checkout would fail here.
                  </span>
                ) : (
                  b.applied.map((r) => (
                    <span key={r.id}>
                      {effect(r)} {r.name}
                    </span>
                  ))
                )}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function DayPicker({
  value,
  onChange,
  single,
  disabled,
}: {
  value: number[];
  onChange: (v: number[]) => void;
  single?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5, 6, 0].map((d) => {
        const on = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            onClick={() =>
              onChange(single ? [d] : on ? value.filter((x) => x !== d) : [...value, d])
            }
            className={cx(
              "h-9 min-w-0 flex-1 rounded-xs border font-mono text-[11px] uppercase transition-[background-color,border-color,transform] duration-150 active:scale-95 disabled:opacity-45",
              on
                ? "border-ink bg-ink text-paper"
                : "border-rule-strong text-ink-2 hover:border-ink",
            )}
          >
            {DOW[d]}
          </button>
        );
      })}
    </div>
  );
}

function RuleForm({
  rule,
  cinemas,
  onDone,
}: {
  rule: Rule | null;
  cinemas: Cinema[];
  onDone: () => void;
}) {
  const { pending, run, fields } = useAction();
  const del = useAction();
  const [mode, setMode] = useState<Rule["mode"]>(rule?.mode ?? "add");
  const [days, setDays] = useState<number[]>(rule?.daysOfWeek ?? []);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const amount = Number(fd.get("amount"));
        const opt = (k: string) => (String(fd.get(k) ?? "") || null) as never;
        run(
          () =>
            savePriceRule({
              id: rule?.id,
              name: String(fd.get("name")),
              mode,
              amountPaise: Math.round(amount * 100),
              cinemaId: opt("cinemaId"),
              category: opt("category"),
              format: opt("format"),
              daysOfWeek: days.length && days.length < 7 ? days : null,
              startMinute: toMin(String(fd.get("start") ?? "")),
              endMinute: toMin(String(fd.get("end") ?? "")),
              priority: Number(fd.get("priority") || 0),
              active: fd.get("active") === "on",
            }),
          { success: "Prices updated.", onOk: onDone },
        );
      }}
    >
      <Field label="Name" htmlFor="pr-name" error={fields.name}>
        <Input
          id="pr-name"
          name="name"
          defaultValue={rule?.name}
          required
          placeholder="Weekend evenings"
        />
      </Field>
      <fieldset>
        <legend className="micro text-ink-2 mb-1.5">Kind</legend>
        <div className="border-rule-strong grid grid-cols-3 border">
          {(
            [
              ["set", "Base price"],
              ["add", "Surcharge"],
              ["percent", "Percent"],
            ] as const
          ).map(([m, l]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              onClick={() => setMode(m)}
              className={cx(
                "min-h-10 text-[13px] transition-colors",
                mode === m ? "bg-ink text-paper" : "text-ink-2 hover:bg-paper-2",
              )}
            >
              {l}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label={mode === "percent" ? "Change (%)" : mode === "set" ? "Price (₹)" : "Amount (₹)"}
          htmlFor="pr-amount"
          error={fields.amountPaise}
          hint={mode === "set" ? "GST included." : "Negative for a discount."}
        >
          <Input
            id="pr-amount"
            name="amount"
            type="number"
            step={mode === "percent" ? "0.5" : "1"}
            required
            defaultValue={rule ? rule.amountPaise / 100 : ""}
            className="font-mono"
          />
        </Field>
        <Field
          label="Priority"
          htmlFor="pr-priority"
          hint="Higher bases win ties; adjustments apply in order."
        >
          <Input
            id="pr-priority"
            name="priority"
            type="number"
            min={0}
            max={99}
            defaultValue={rule?.priority ?? 1}
            className="font-mono"
          />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Cinema" htmlFor="pr-cinema">
          <Select id="pr-cinema" name="cinemaId" defaultValue={rule?.cinemaId ?? ""}>
            <option value="">All</option>
            {cinemas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortCode} · {c.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Seats" htmlFor="pr-cat">
          <Select id="pr-cat" name="category" defaultValue={rule?.category ?? ""}>
            <option value="">All</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Format" htmlFor="pr-format">
          <Select id="pr-format" name="format" defaultValue={rule?.format ?? ""}>
            <option value="">All</option>
            {FORMATS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <fieldset>
        <legend className="micro text-ink-2 mb-1.5">
          Days {days.length === 0 && <span className="text-ink-3 normal-case">(every day)</span>}
        </legend>
        <DayPicker value={days} onChange={setDays} />
      </fieldset>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Shows from" htmlFor="pr-start" hint="Leave blank for opening.">
          <Input
            id="pr-start"
            name="start"
            type="time"
            defaultValue={rule?.startMinute != null ? hhmm(rule.startMinute) : ""}
            className="font-mono"
          />
        </Field>
        <Field
          label="Shows before"
          htmlFor="pr-end"
          error={fields.endMinute}
          hint="Leave blank for close."
        >
          <Input
            id="pr-end"
            name="end"
            type="time"
            defaultValue={rule?.endMinute != null ? hhmm(rule.endMinute) : ""}
            className="font-mono"
          />
        </Field>
      </div>
      <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
        <input
          type="checkbox"
          name="active"
          defaultChecked={rule?.active ?? true}
          className="accent-ink size-4"
        />
        Rule is on
      </label>
      <div className="border-rule mt-2 flex items-center justify-between gap-2 border-t pt-4">
        {rule ? (
          <Btn
            variant="danger"
            size="sm"
            disabled={del.pending}
            onClick={() =>
              confirm(`Delete “${rule.name}”?`) &&
              del.run(() => deletePriceRule(rule.id), { success: "Rule deleted.", onOk: onDone })
            }
          >
            Delete
          </Btn>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={onDone}>
            Cancel
          </Btn>
          <Btn type="submit" variant="primary" disabled={pending}>
            {pending ? "Saving…" : "Save rule"}
          </Btn>
        </div>
      </div>
    </form>
  );
}
