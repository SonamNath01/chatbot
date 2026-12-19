"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { reorderOffers, saveOffer, setOfferActive } from "@/app/admin/(panel)/offers/actions";
import { ReorderList, TriPreview } from "./reorder";
import { DOW } from "@/lib/admin/format";
import { fmtIST } from "@/lib/time";
import type { OfferBenefit, OfferEligibility, SeatCategory } from "@/lib/types";
import { DayPicker, FORMATS } from "./pricing-manager";
import { Switch } from "./pricing-switch";
import { Badge, Btn, EmptyState, Field, Input, Select, Textarea, cx, type Tone } from "./ui";
import { useAction } from "./use-action";

type L = { en: string; hi: string; gu: string };
export interface OfferRow {
  id: string;
  code: string;
  kind: "bank" | "weekday" | "student" | "senior" | "combo" | "promo";
  title: L;
  description: L;
  benefit: OfferBenefit;
  eligibility: OfferEligibility;
  validFrom: Date;
  validTo: Date;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  autoApply: boolean;
  active: boolean;
  redemptions: number;
}
type Cinema = { id: string; name: string; shortCode: string };
type Fnb = { slug: string; name: string; pricePaise: number };

const KINDS = {
  bank: "Bank",
  weekday: "Weekday",
  student: "Student",
  senior: "Senior",
  combo: "Combo",
  promo: "Promo",
} as const;
const CATS: { id: SeatCategory; label: string }[] = [
  { id: "classic", label: "Classic" },
  { id: "prime", label: "Prime" },
  { id: "recliner", label: "Recliner" },
  { id: "wheelchair", label: "Wheelchair" },
  { id: "companion", label: "Companion" },
];
const CHANNELS = [
  { id: "web", label: "Website" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "box_office", label: "Box office" },
] as const;
const rupee = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
const hhmm = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const toMin = (t: string) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : undefined);
const local = (d: Date) => fmtIST(d, "yyyy-MM-dd'T'HH:mm");
const catLabel = (c?: SeatCategory) => CATS.find((x) => x.id === c)?.label.toLowerCase();

function benefitText(b: OfferBenefit, fnb: Fnb[]) {
  switch (b.type) {
    case "percent":
      return `${b.percent}% off ${b.appliesTo}${b.maxPaise ? `, up to ${rupee(b.maxPaise)}` : ""}`;
    case "flat":
      return `${rupee(b.amountPaise)} off ${b.appliesTo}`;
    case "bogo":
      return `Buy one, get one${b.category ? ` · ${catLabel(b.category)}` : ""}`;
    case "seat_price":
      return `${b.category ? CATS.find((c) => c.id === b.category)?.label : "Seats"} at ${rupee(b.pricePaise)}`;
    case "fnb_combo":
      return `${fnb.find((f) => f.slug === b.itemSlug)?.name ?? b.itemSlug} at ${rupee(b.pricePaise)}`;
  }
}

function eligibilityChips(e: OfferEligibility, cinemas: Cinema[]) {
  const out: string[] = [];
  if (e.minTickets) out.push(`${e.minTickets}+ tickets`);
  if (e.maxTickets) out.push(`max ${e.maxTickets}`);
  if (e.daysOfWeek?.length)
    out.push(
      [...e.daysOfWeek]
        .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
        .map((d) => DOW[d])
        .join(" "),
    );
  if (e.startMinute != null) out.push(`from ${hhmm(e.startMinute)}`);
  if (e.endMinute != null) out.push(`before ${hhmm(e.endMinute)}`);
  if (e.categories?.length) out.push(e.categories.join(" / "));
  if (e.formats?.length)
    out.push(e.formats.map((f) => FORMATS.find((x) => x.id === f)?.label).join(" / "));
  if (e.cinemaIds?.length)
    out.push(e.cinemaIds.map((id) => cinemas.find((c) => c.id === id)?.shortCode ?? "?").join(" "));
  if (e.cardBins?.length) out.push(`cards ${e.cardBins.join(", ")}`);
  if (e.requiresId) out.push(`${e.requiresId} ID`);
  if (e.minSubtotalPaise) out.push(`min ${rupee(e.minSubtotalPaise)}`);
  if (e.channels?.length) out.push(`${e.channels.join(" / ")} only`);
  if (e.newCustomersOnly) out.push("first booking");
  return out;
}

function status(o: OfferRow, now: Date): { label: string; tone: Tone } {
  if (!o.active) return { label: "Paused", tone: "neutral" };
  if (now < new Date(o.validFrom)) return { label: "Scheduled", tone: "caution" };
  if (now > new Date(o.validTo)) return { label: "Ended", tone: "neutral" };
  if (o.usageLimit != null && o.usedCount >= o.usageLimit)
    return { label: "Claimed", tone: "exit" };
  return { label: "Live", tone: "go" };
}

export function OfferManager(props: {
  offers: OfferRow[];
  fnb: Fnb[];
  cinemas: Cinema[];
  canWrite: boolean;
  scopeCinemaId: string | null;
  now: string;
}) {
  const { offers, fnb, cinemas, canWrite, scopeCinemaId } = props;
  const now = new Date(props.now);
  const [editing, setEditing] = useState<OfferRow | "new" | null>(null);
  const { run, pending } = useAction();
  const reorder = useAction();
  const [list, setList] = useState(offers);
  const [prev, setPrev] = useState(offers);
  if (prev !== offers) {
    setPrev(offers);
    setList(offers);
  }
  const owns = (o: OfferRow) =>
    canWrite &&
    (!scopeCinemaId ||
      (o.eligibility.cinemaIds?.length === 1 && o.eligibility.cinemaIds[0] === scopeCinemaId));
  const live = offers.filter((o) => status(o, now).label === "Live").length;
  return (
    <div className="mt-8">
      <div className="border-rule flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <p className="micro text-ink-3">
          {live} live · {offers.length} total
        </p>
        {canWrite ? (
          <Btn variant="primary" size="sm" onClick={() => setEditing("new")}>
            New offer
          </Btn>
        ) : (
          <Badge>Read only</Badge>
        )}
      </div>
      {offers.length ? (
        <ReorderList
          items={list}
          keyOf={(o) => o.id}
          labelOf={(o) => o.code}
          disabled={!canWrite || !!scopeCinemaId || reorder.pending}
          onReorder={(next) => {
            setList(next);
            reorder.run(() => reorderOffers(next.map((o) => o.id)), { success: "Order saved." });
          }}
        >
          {(o) => {
            const st = status(o, now);
            const ratio = o.usageLimit ? Math.min(1, o.usedCount / o.usageLimit) : null;
            return (
              <div
                className={cx(
                  "group border-rule grid gap-x-6 gap-y-3 border-b py-5 md:grid-cols-[170px_minmax(0,1fr)] lg:grid-cols-[180px_minmax(0,1fr)_220px_auto]",
                  !o.active && "text-ink-3",
                )}
              >
                <div className="md:border-rule-strong relative flex flex-col justify-between gap-2 md:border-r md:border-dashed md:pr-6">
                  <span className="font-mono text-[20px] leading-none font-medium tracking-[0.04em]">
                    {o.code}
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    <Badge>{KINDS[o.kind]}</Badge>
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="font-display text-[24px] leading-tight">{o.title.en}</p>
                  <p className="text-ink-2 mt-1 text-[14px]">{benefitText(o.benefit, fnb)}</p>
                  <p className="mt-2 flex flex-wrap gap-1">
                    {eligibilityChips(o.eligibility, cinemas).map((c) => (
                      <span
                        key={c}
                        className="border-rule text-ink-2 rounded-xs border px-1.5 py-0.5 text-[12.5px] font-medium"
                      >
                        {c}
                      </span>
                    ))}
                    {o.autoApply && (
                      <span className="border-ink rounded-xs border px-1.5 py-0.5 text-[12.5px] font-medium">
                        auto-applies
                      </span>
                    )}
                  </p>
                </div>
                <div className="text-ink-2 flex flex-col gap-2 font-mono text-[12px] tabular-nums md:col-start-2 lg:col-start-auto">
                  <span>
                    {fmtIST(o.validFrom, "d MMM")} → {fmtIST(o.validTo, "d MMM yyyy")}
                  </span>
                  {ratio == null ? (
                    <span>{o.usedCount} used · no cap</span>
                  ) : (
                    <span className="flex items-center gap-2">
                      <span className="bg-paper-3 relative h-[3px] flex-1" aria-hidden>
                        <span
                          className={cx(
                            "absolute inset-y-0 left-0",
                            ratio >= 0.9 ? "bg-exit" : "bg-ink",
                          )}
                          style={{ width: `${ratio * 100}%` }}
                        />
                      </span>
                      <span>
                        {o.usedCount}/{o.usageLimit}
                      </span>
                    </span>
                  )}
                  <span className="text-ink-3">
                    {o.redemptions} redeemed{o.perUserLimit ? ` · ${o.perUserLimit} per guest` : ""}
                  </span>
                </div>
                <div className="flex items-center gap-3 md:col-start-2 lg:col-start-auto lg:justify-end">
                  <Switch
                    checked={o.active}
                    label={`${o.code} ${o.active ? "on" : "off"}`}
                    disabled={!owns(o) || pending}
                    title={
                      canWrite && !owns(o)
                        ? "Runs beyond your cinema. A super admin can change it."
                        : undefined
                    }
                    onClick={() =>
                      run(() => setOfferActive(o.id, !o.active), {
                        success: o.active ? `${o.code} paused.` : `${o.code} is on.`,
                      })
                    }
                  />
                  {owns(o) && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditing(o)}
                      aria-label={`Edit ${o.code}`}
                    >
                      Edit
                    </Btn>
                  )}
                </div>
              </div>
            );
          }}
        </ReorderList>
      ) : (
        <EmptyState
          art="stub"
          title="No offers running."
          body="Make one for Tuesdays, students or a bank partner. Guests see it on the offers page and the assistant mentions it."
        />
      )}
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={
          editing === "new" ? "New offer" : `Edit ${editing ? (editing as OfferRow).code : ""}`
        }
        className="max-h-[92dvh] max-w-3xl! overflow-y-auto"
      >
        {editing && (
          <OfferForm
            key={editing === "new" ? "new" : editing.id}
            offer={editing === "new" ? null : editing}
            fnb={fnb}
            cinemas={cinemas}
            scopeCinemaId={scopeCinemaId}
            now={now}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </div>
  );
}

function Chips<T extends string>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: readonly { id: T; label: string }[];
  value: T[];
  onChange: (v: T[]) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button
            key={o.id}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o.id) : [...value, o.id])}
            className={cx(
              "min-h-8 rounded-xs border px-2.5 text-[13px] transition-[background-color,border-color,transform] duration-150 active:scale-95 disabled:opacity-45",
              on
                ? "border-ink bg-ink text-paper"
                : "border-rule-strong text-ink-2 hover:border-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Section({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <fieldset className="border-rule border-t pt-4">
      <legend className="contents">
        <span className="micro text-ink-3 flex items-baseline gap-2">
          <span className="text-exit">{n}</span>
          {title}
        </span>
      </legend>
      <div className="mt-3 flex flex-col gap-4">{children}</div>
    </fieldset>
  );
}

const LANGS = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "gu", label: "ગુજરાતી" },
] as const;

function OfferForm({
  offer,
  fnb,
  cinemas,
  scopeCinemaId,
  now,
  onDone,
}: {
  offer: OfferRow | null;
  fnb: Fnb[];
  cinemas: Cinema[];
  scopeCinemaId: string | null;
  now: Date;
  onDone: () => void;
}) {
  const { pending, run, fields } = useAction();
  const e0 = offer?.eligibility ?? {};
  const [lang, setLang] = useState<"en" | "hi" | "gu">("en");
  const [type, setType] = useState<OfferBenefit["type"]>(offer?.benefit.type ?? "percent");
  const [days, setDays] = useState<number[]>(e0.daysOfWeek ?? []);
  const [cats, setCats] = useState<SeatCategory[]>(e0.categories ?? []);
  const [formats, setFormats] = useState(e0.formats ?? []);
  const [cinemaIds, setCinemaIds] = useState<string[]>(
    scopeCinemaId ? [scopeCinemaId] : (e0.cinemaIds ?? []),
  );
  const [channels, setChannels] = useState(e0.channels ?? []);
  const b = offer?.benefit as Partial<Record<string, unknown>> | undefined;
  const bv = (k: string) => (b && b[k] != null ? b[k] : undefined) as number | string | undefined;
  const err = (k: string) => fields[k];
  const [preview, setPreview] = useState<Parameters<typeof saveOffer>[0] | null>(null);

  return (
    <form
      className="flex flex-col gap-6"
      onInvalidCapture={(ev) => {
        const l = (ev.target as HTMLElement).closest("[lang]")?.getAttribute("lang");
        if (l === "en" || l === "hi" || l === "gu") setLang(l);
      }}
      onSubmit={(ev) => {
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        const s = (k: string) => String(fd.get(k) ?? "").trim();
        const num = (k: string) => (s(k) === "" ? undefined : Number(s(k)));
        const rp = (k: string) => (num(k) == null ? undefined : Math.round(num(k)! * 100));
        const l10n = (k: string) => ({ en: s(`${k}.en`), hi: s(`${k}.hi`), gu: s(`${k}.gu`) });
        const cat = (s("b.category") || undefined) as SeatCategory | undefined;
        const appliesTo = (s("b.appliesTo") || "tickets") as "tickets";
        const benefit: OfferBenefit =
          type === "percent"
            ? { type, percent: num("b.percent") ?? 0, maxPaise: rp("b.max"), appliesTo }
            : type === "flat"
              ? { type, amountPaise: rp("b.amount") ?? 0, appliesTo }
              : type === "bogo"
                ? { type, category: cat }
                : type === "seat_price"
                  ? { type, pricePaise: rp("b.price") ?? 0, category: cat }
                  : { type, itemSlug: s("b.item"), pricePaise: rp("b.price") ?? 0 };
        setPreview({
          id: offer?.id,
          code: s("code"),
          kind: s("kind") as OfferRow["kind"],
          title: l10n("title"),
          description: l10n("description"),
          benefit,
          eligibility: {
            minTickets: num("minTickets"),
            maxTickets: num("maxTickets"),
            daysOfWeek: days.length && days.length < 7 ? days : undefined,
            startMinute: toMin(s("start")),
            endMinute: toMin(s("end")),
            categories: cats,
            formats,
            cinemaIds,
            cardBins: s("bins")
              .split(/[\s,]+/)
              .filter(Boolean),
            requiresId: (s("requiresId") || undefined) as "student" | undefined,
            minSubtotalPaise: rp("minSubtotal"),
            channels,
            newCustomersOnly: fd.get("newCustomersOnly") === "on",
          },
          validFrom: s("validFrom"),
          validTo: s("validTo"),
          usageLimit: num("usageLimit") ?? null,
          perUserLimit: num("perUserLimit") ?? null,
          autoApply: fd.get("autoApply") === "on",
          active: fd.get("active") === "on",
        });
      }}
    >
      {preview && (
        <div className="flex flex-col gap-3">
          <p className="text-ink-2 text-[14px]">
            How guests see it on the offers page and in chat. Check all three, then save.
          </p>
          <TriPreview
            title={preview.title as L}
            body={preview.description as L}
            extra={
              <p className="mt-auto flex flex-wrap items-center gap-2 pt-2 text-[12.5px]">
                <span className="text-amber font-mono tracking-[0.06em]">
                  {preview.code.toUpperCase()}
                </span>
                <span className="text-ink-3">
                  {preview.validFrom && fmtIST(new Date(preview.validFrom), "d MMM")} →{" "}
                  {preview.validTo && fmtIST(new Date(preview.validTo), "d MMM")}
                </span>
              </p>
            }
          />
          <p className="text-ink-2 text-[13.5px]">
            {benefitText(preview.benefit as OfferBenefit, fnb)}
          </p>
        </div>
      )}
      <div hidden={!!preview} className="flex flex-col gap-6">
        <Section n="01" title="The offer">
          <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
            <Field
              label="Code"
              htmlFor="of-code"
              error={err("code")}
              hint="What guests type. Letters and digits."
            >
              <Input
                id="of-code"
                name="code"
                defaultValue={offer?.code}
                required
                maxLength={20}
                className="font-mono uppercase"
                autoComplete="off"
                placeholder="MONSOON20"
              />
            </Field>
            <Field label="Kind" htmlFor="of-kind">
              <Select id="of-kind" name="kind" defaultValue={offer?.kind ?? "promo"}>
                {Object.entries(KINDS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <div role="tablist" aria-label="Language" className="border-rule flex gap-4 border-b">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="tab"
                aria-selected={lang === l.id}
                onClick={() => setLang(l.id)}
                className={cx(
                  "-mb-px border-b-2 pb-2 text-[14px] transition-colors",
                  lang === l.id
                    ? "border-exit text-ink"
                    : "text-ink-3 hover:text-ink border-transparent",
                )}
              >
                {l.label}
                {l.id === "en" && <span className="text-exit"> *</span>}
              </button>
            ))}
          </div>
          {LANGS.map((l) => (
            <div key={l.id} hidden={lang !== l.id} lang={l.id} className="flex flex-col gap-4">
              <Field label="Title" htmlFor={`of-title-${l.id}`} error={err(`title.${l.id}`)}>
                <Input
                  id={`of-title-${l.id}`}
                  name={`title.${l.id}`}
                  defaultValue={offer?.title[l.id]}
                  required={l.id === "en"}
                />
              </Field>
              <Field
                label="Description"
                htmlFor={`of-desc-${l.id}`}
                error={err(`description.${l.id}`)}
              >
                <Textarea
                  id={`of-desc-${l.id}`}
                  name={`description.${l.id}`}
                  defaultValue={offer?.description[l.id]}
                  required={l.id === "en"}
                  className="min-h-20"
                />
              </Field>
            </div>
          ))}
        </Section>

        <Section n="02" title="What the guest gets">
          <Field label="Benefit" htmlFor="of-type">
            <Select
              id="of-type"
              value={type}
              onChange={(e) => setType(e.target.value as OfferBenefit["type"])}
            >
              <option value="percent">Percent off</option>
              <option value="flat">Flat amount off</option>
              <option value="bogo">Buy one, get one</option>
              <option value="seat_price">Fixed seat price</option>
              <option value="fnb_combo">Combo price</option>
            </Select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            {type === "percent" && (
              <>
                <Field label="Percent" htmlFor="of-pct" error={err("benefit.percent")}>
                  <Input
                    id="of-pct"
                    name="b.percent"
                    type="number"
                    min={1}
                    max={100}
                    required
                    defaultValue={bv("percent")}
                    className="font-mono"
                  />
                </Field>
                <Field label="Cap (₹)" htmlFor="of-max" hint="Blank for no cap.">
                  <Input
                    id="of-max"
                    name="b.max"
                    type="number"
                    min={0}
                    defaultValue={bv("maxPaise") != null ? Number(bv("maxPaise")) / 100 : ""}
                    className="font-mono"
                  />
                </Field>
              </>
            )}
            {type === "flat" && (
              <Field label="Amount (₹)" htmlFor="of-amt" error={err("benefit.amountPaise")}>
                <Input
                  id="of-amt"
                  name="b.amount"
                  type="number"
                  min={1}
                  required
                  defaultValue={bv("amountPaise") != null ? Number(bv("amountPaise")) / 100 : ""}
                  className="font-mono"
                />
              </Field>
            )}
            {(type === "percent" || type === "flat") && (
              <Field label="Off" htmlFor="of-applies">
                <Select
                  id="of-applies"
                  name="b.appliesTo"
                  defaultValue={(bv("appliesTo") as string) ?? "tickets"}
                >
                  <option value="tickets">Tickets</option>
                  <option value="fnb">Food & drink</option>
                  <option value="total">Whole order</option>
                </Select>
              </Field>
            )}
            {(type === "seat_price" || type === "fnb_combo") && (
              <Field label="Price (₹)" htmlFor="of-price" error={err("benefit.pricePaise")}>
                <Input
                  id="of-price"
                  name="b.price"
                  type="number"
                  min={0}
                  required
                  defaultValue={bv("pricePaise") != null ? Number(bv("pricePaise")) / 100 : ""}
                  className="font-mono"
                />
              </Field>
            )}
            {(type === "bogo" || type === "seat_price") && (
              <Field label="Seats" htmlFor="of-bcat">
                <Select
                  id="of-bcat"
                  name="b.category"
                  defaultValue={(bv("category") as string) ?? ""}
                >
                  <option value="">Any</option>
                  {CATS.slice(0, 3).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {type === "fnb_combo" && (
              <Field
                label="Item"
                htmlFor="of-item"
                error={err("benefit.itemSlug")}
                className="sm:col-span-2"
              >
                <Select
                  id="of-item"
                  name="b.item"
                  defaultValue={(bv("itemSlug") as string) ?? ""}
                  required
                >
                  <option value="">Choose</option>
                  {fnb.map((f) => (
                    <option key={f.slug} value={f.slug}>
                      {f.name} · {rupee(f.pricePaise)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
        </Section>

        <Section n="03" title="Who and when">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Field label="Min tickets" htmlFor="of-min">
              <Input
                id="of-min"
                name="minTickets"
                type="number"
                min={1}
                max={10}
                defaultValue={e0.minTickets}
                className="font-mono"
              />
            </Field>
            <Field label="Max tickets" htmlFor="of-maxt" error={err("eligibility.maxTickets")}>
              <Input
                id="of-maxt"
                name="maxTickets"
                type="number"
                min={1}
                max={10}
                defaultValue={e0.maxTickets}
                className="font-mono"
              />
            </Field>
            <Field label="Shows from" htmlFor="of-start">
              <Input
                id="of-start"
                name="start"
                type="time"
                defaultValue={e0.startMinute != null ? hhmm(e0.startMinute) : ""}
                className="font-mono"
              />
            </Field>
            <Field label="Shows before" htmlFor="of-end" error={err("eligibility.endMinute")}>
              <Input
                id="of-end"
                name="end"
                type="time"
                defaultValue={e0.endMinute != null ? hhmm(e0.endMinute) : ""}
                className="font-mono"
              />
            </Field>
          </div>
          <div>
            <p className="micro text-ink-2 mb-1.5">
              Show days{" "}
              {days.length === 0 && <span className="text-ink-3 normal-case">(every day)</span>}
            </p>
            <DayPicker value={days} onChange={setDays} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <p className="micro text-ink-2 mb-1.5">Seats</p>
              <Chips options={CATS} value={cats} onChange={setCats} />
            </div>
            <div>
              <p className="micro text-ink-2 mb-1.5">Formats</p>
              <Chips options={FORMATS} value={formats} onChange={setFormats} />
            </div>
            <div>
              <p className="micro text-ink-2 mb-1.5">
                Cinemas{" "}
                {scopeCinemaId && <span className="text-ink-3 normal-case">(yours only)</span>}
              </p>
              <Chips
                options={cinemas.map((c) => ({ id: c.id, label: c.shortCode }))}
                value={cinemaIds}
                onChange={setCinemaIds}
                disabled={!!scopeCinemaId}
              />
            </div>
            <div>
              <p className="micro text-ink-2 mb-1.5">Channels</p>
              <Chips options={CHANNELS} value={channels} onChange={setChannels} />
            </div>
          </div>
          <p className="text-ink-3 -mt-1 text-[12px]">
            Nothing selected means every option qualifies.
          </p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Card BINs"
              htmlFor="of-bins"
              error={err("eligibility.cardBins.0")}
              hint="First digits, comma separated."
            >
              <Input
                id="of-bins"
                name="bins"
                defaultValue={e0.cardBins?.join(", ")}
                className="font-mono"
                inputMode="numeric"
                placeholder="411111, 524242"
              />
            </Field>
            <Field label="ID at entry" htmlFor="of-id">
              <Select id="of-id" name="requiresId" defaultValue={e0.requiresId ?? ""}>
                <option value="">Not needed</option>
                <option value="student">Student ID</option>
                <option value="senior">Senior ID</option>
              </Select>
            </Field>
            <Field label="Min order (₹)" htmlFor="of-minsub">
              <Input
                id="of-minsub"
                name="minSubtotal"
                type="number"
                min={0}
                defaultValue={e0.minSubtotalPaise != null ? e0.minSubtotalPaise / 100 : ""}
                className="font-mono"
              />
            </Field>
          </div>
          <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
            <input
              type="checkbox"
              name="newCustomersOnly"
              defaultChecked={!!e0.newCustomersOnly}
              className="accent-ink size-4"
            />
            First booking only
          </label>
        </Section>

        <Section n="04" title="Validity and limits">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts (IST)" htmlFor="of-from">
              <Input
                id="of-from"
                name="validFrom"
                type="datetime-local"
                required
                defaultValue={local(offer?.validFrom ?? now)}
                className="font-mono"
              />
            </Field>
            <Field label="Ends (IST)" htmlFor="of-to" error={err("validTo")}>
              <Input
                id="of-to"
                name="validTo"
                type="datetime-local"
                required
                defaultValue={local(offer?.validTo ?? new Date(now.getTime() + 30 * 86400000))}
                className="font-mono"
              />
            </Field>
            <Field
              label="Total uses"
              htmlFor="of-limit"
              hint={
                offer
                  ? `${offer.usedCount} used so far. Blank for unlimited.`
                  : "Blank for unlimited."
              }
            >
              <Input
                id="of-limit"
                name="usageLimit"
                type="number"
                min={1}
                defaultValue={offer?.usageLimit ?? ""}
                className="font-mono"
              />
            </Field>
            <Field label="Uses per guest" htmlFor="of-peruser" hint="Matched by phone or email.">
              <Input
                id="of-peruser"
                name="perUserLimit"
                type="number"
                min={1}
                defaultValue={offer?.perUserLimit ?? ""}
                className="font-mono"
              />
            </Field>
          </div>
          <div className="flex flex-wrap gap-x-6">
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
              <input
                type="checkbox"
                name="autoApply"
                defaultChecked={offer?.autoApply ?? false}
                className="accent-ink size-4"
              />
              Apply automatically when eligible
            </label>
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
              <input
                type="checkbox"
                name="active"
                defaultChecked={offer?.active ?? true}
                className="accent-ink size-4"
              />
              Offer is on
            </label>
          </div>
        </Section>
      </div>
      <div className="border-rule bg-paper sticky -bottom-6 -mx-6 -mb-6 flex justify-end gap-2 border-t px-6 py-4">
        <Btn variant="ghost" onClick={() => (preview ? setPreview(null) : onDone())}>
          {preview ? "Keep editing" : "Cancel"}
        </Btn>
        {preview ? (
          <Btn
            variant="primary"
            disabled={pending}
            onClick={() =>
              run(() => saveOffer(preview), {
                success: offer ? "Offer saved." : "Offer created.",
                onOk: onDone,
              })
            }
          >
            {pending ? "Saving…" : offer ? "Save offer" : "Create offer"}
          </Btn>
        ) : (
          <Btn type="submit" variant="primary">
            Preview
          </Btn>
        )}
      </div>
    </form>
  );
}
