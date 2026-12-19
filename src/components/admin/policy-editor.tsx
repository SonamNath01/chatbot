"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { activatePolicyVersion, savePolicy } from "@/app/admin/(panel)/policy/actions";
import { describePolicy, quoteCancellation } from "@/lib/booking/cancellation";
import { buildBreakdown } from "@/lib/booking/pricing";
import type { CancellationPolicy, CancellationQuote } from "@/lib/types";
import { Badge, Btn, Input, Panel, cx } from "./ui";
import { useAction } from "./use-action";

const SAMPLE = buildBreakdown({
  seats: [
    { seatId: "a", label: "F7", category: "prime", pricePaise: 40000 },
    { seatId: "b", label: "F8", category: "prime", pricePaise: 40000 },
  ],
  fnb: [{ label: "Interval Combo", qty: 1, unitPaise: 12920, totalPaise: 12920 }],
  discountPaise: 0,
  offer: null,
});
const rupee = (p: number) => `₹${Math.round(p / 100).toLocaleString("en-IN")}`;
const hours = (h: number) =>
  h < 1 ? `${Math.round(h * 60)} min` : `${Number.isInteger(h) ? h : h.toFixed(1)}h`;
const REASON: Record<NonNullable<CancellationQuote["reason"]>, string> = {
  too_late: "Too close to the show. Cancellation is closed.",
  show_started: "The show has started.",
  already_cancelled: "Already cancelled.",
  not_paid: "Not paid.",
};

export function PolicyEditor({
  policy,
  canWrite,
}: {
  policy: CancellationPolicy;
  canWrite: boolean;
}) {
  const [draft, setDraft] = useState(policy);
  const [note, setNote] = useState("");
  const [probe, setProbe] = useState(6);
  const { run, pending, fields } = useAction();
  const dirty = JSON.stringify(draft) !== JSON.stringify(policy);
  const valid =
    draft.tiers.length > 0 &&
    new Set(draft.tiers.map((t) => t.minHoursBefore)).size === draft.tiers.length;
  const span = Math.max(
    24,
    Math.ceil(Math.max(...draft.tiers.map((t) => t.minHoursBefore), 1) * 2),
  );
  const quote = quoteCancellation({
    policy: draft,
    status: "paid",
    showStartsAt: new Date(probe * 3_600_000),
    now: new Date(0),
    breakdown: SAMPLE,
    paidPaise: SAMPLE.totalPaise,
  });
  const setTier = (i: number, k: keyof CancellationPolicy["tiers"][number], v: number) =>
    setDraft((d) => ({ ...d, tiers: d.tiers.map((t, j) => (j === i ? { ...t, [k]: v } : t)) }));

  return (
    <div className="mt-8 flex flex-col gap-8">
      <section aria-labelledby="tl-title" className="border-rule border">
        <div className="border-rule flex flex-wrap items-baseline justify-between gap-3 border-b px-4 py-3">
          <h2 id="tl-title" className="text-[15px] font-semibold">
            Refund timeline
          </h2>
          <span className="micro text-ink-3">
            Sample: 2 Prime seats + a combo · {rupee(SAMPLE.totalPaise)} paid
          </span>
        </div>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className="p-4 md:p-6">
            <Timeline policy={draft} span={span} probe={probe} onProbe={setProbe} />
            <label className="mt-2 flex items-center gap-3">
              <span className="micro text-ink-2 shrink-0">Cancel at</span>
              <input
                type="range"
                min={0}
                max={span}
                step={0.25}
                value={probe}
                onChange={(e) => setProbe(Number(e.target.value))}
                className="accent-ink w-full"
                aria-valuetext={`${hours(probe)} before the show`}
              />
            </label>
          </div>
          <div
            className="border-rule bg-paper-2 flex flex-col justify-between gap-6 border-t p-5 lg:border-t-0 lg:border-l"
            aria-live="polite"
          >
            <div>
              <p className="micro text-ink-3">{hours(probe)} before the show</p>
              <p
                className={cx(
                  "mt-3 font-mono text-[44px] leading-none tracking-[-0.02em] tabular-nums",
                  !quote.allowed && "text-ink-3",
                )}
              >
                {rupee(quote.refundPaise)}
              </p>
              <p className="text-ink-2 mt-2 text-[13px]">
                {quote.allowed
                  ? `back of ${rupee(quote.paidPaise)}`
                  : REASON[quote.reason ?? "too_late"]}
              </p>
            </div>
            {quote.allowed && (
              <dl className="border-rule text-ink-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 border-t pt-4 font-mono text-[12px] tabular-nums">
                <dt>Refund rate</dt>
                <dd className="text-right">{quote.percent}%</dd>
                <dt>Fee ({SAMPLE.seats.length} tickets)</dt>
                <dd className="text-right">−{rupee(quote.feePaise)}</dd>
                <dt>Convenience fee</dt>
                <dd className="text-right">{draft.refundConvenienceFee ? "refunded" : "kept"}</dd>
                <dt>Food & drink</dt>
                <dd className="text-right">{draft.refundFnb ? "refunded" : "kept"}</dd>
              </dl>
            )}
          </div>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel
          title="Windows"
          meta="Checked from the earliest"
          actions={!canWrite && <Badge>Read only</Badge>}
        >
          <ol className="flex flex-col">
            {draft.tiers.map((t, i) => (
              <li
                key={i}
                className="border-rule grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-3 border-b py-3 first:pt-0"
              >
                <label className="flex flex-col gap-1.5">
                  <span className="micro text-ink-2">From (hours)</span>
                  <Input
                    type="number"
                    min={0}
                    max={720}
                    step={0.5}
                    value={t.minHoursBefore}
                    disabled={!canWrite}
                    onChange={(e) => setTier(i, "minHoursBefore", Number(e.target.value))}
                    className="font-mono"
                    aria-label={`Window ${i + 1}: hours before the show`}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="micro text-ink-2">Refund %</span>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={t.refundPercent}
                    disabled={!canWrite}
                    onChange={(e) => setTier(i, "refundPercent", Number(e.target.value))}
                    className="font-mono"
                    aria-label={`Window ${i + 1}: refund percent`}
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <span className="micro text-ink-2">Fee ₹/ticket</span>
                  <Input
                    type="number"
                    min={0}
                    value={t.feePerTicketPaise / 100}
                    disabled={!canWrite}
                    onChange={(e) =>
                      setTier(i, "feePerTicketPaise", Math.round(Number(e.target.value) * 100))
                    }
                    className="font-mono"
                    aria-label={`Window ${i + 1}: fee per ticket in rupees`}
                  />
                </label>
                {canWrite ? (
                  <Btn
                    size="sm"
                    variant="ghost"
                    disabled={draft.tiers.length < 2}
                    onClick={() =>
                      setDraft((d) => ({ ...d, tiers: d.tiers.filter((_, j) => j !== i) }))
                    }
                    aria-label={`Remove window ${i + 1}`}
                  >
                    Remove
                  </Btn>
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ol>
          {(fields.tiers || !valid) && (
            <p role="alert" className="text-exit-ink mt-3 text-[13px]">
              {fields.tiers ?? "Two windows start at the same hour."}
            </p>
          )}
          {canWrite && draft.tiers.length < 6 && (
            <Btn
              size="sm"
              className="mt-4"
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  tiers: [
                    ...d.tiers,
                    {
                      minHoursBefore: Math.max(
                        0,
                        Math.min(...d.tiers.map((t) => t.minHoursBefore)) / 2,
                      ),
                      refundPercent: 25,
                      feePerTicketPaise: 0,
                    },
                  ],
                }))
              }
            >
              Add window
            </Btn>
          )}
          <div className="border-rule mt-6 flex flex-col gap-2 border-t pt-4">
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
              <input
                type="checkbox"
                className="accent-ink size-4"
                checked={draft.refundConvenienceFee}
                disabled={!canWrite}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, refundConvenienceFee: e.target.checked }))
                }
              />
              Refund the convenience fee
            </label>
            <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
              <input
                type="checkbox"
                className="accent-ink size-4"
                checked={draft.refundFnb}
                disabled={!canWrite}
                onChange={(e) => setDraft((d) => ({ ...d, refundFnb: e.target.checked }))}
              />
              Refund pre-ordered food & drink
            </label>
          </div>
        </Panel>

        <Panel title="As guests read it" meta="Site, assistant and e-ticket">
          <blockquote className="text-[20px] leading-[1.45] font-medium text-balance md:text-[22px]">
            {describePolicy(draft)}
          </blockquote>
          {canWrite && (
            <p className="text-ink-3 mt-6 text-[13px]">
              The cancellation FAQ is written by hand. If you change the windows, update it in{" "}
              <Link
                href="/admin/bot#faq"
                className="text-ink decoration-rule-strong hover:decoration-ink underline underline-offset-4"
              >
                Bot settings
              </Link>{" "}
              so the assistant says the same thing.
            </p>
          )}
          {canWrite && (
            <div className="border-rule mt-6 flex items-center justify-end gap-2 border-t pt-4">
              {dirty && (
                <Input
                  aria-label="What changed"
                  placeholder="What changed (saved with this version)"
                  value={note}
                  maxLength={200}
                  onChange={(e) => setNote(e.target.value)}
                  className="mr-auto max-w-sm"
                />
              )}
              <Btn variant="ghost" disabled={!dirty || pending} onClick={() => setDraft(policy)}>
                Reset
              </Btn>
              <Btn
                variant="primary"
                disabled={!dirty || !valid || pending}
                onClick={() =>
                  run(() => savePolicy(draft, note), {
                    success: "New version published. New quotes use it now.",
                    onOk: () => setNote(""),
                  })
                }
              >
                {pending ? "Saving…" : "Publish policy"}
              </Btn>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}

const W = 720;
const H = 220;
const PAD = { l: 16, r: 44, t: 30, b: 40 };
const PW = W - PAD.l - PAD.r;
const PH = H - PAD.t - PAD.b;

function Timeline({
  policy,
  span,
  probe,
  onProbe,
}: {
  policy: CancellationPolicy;
  span: number;
  probe: number;
  onProbe: (h: number) => void;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const x = (h: number) => PAD.l + PW - Math.sqrt(Math.min(h, span) / span) * PW;
  const y = (pct: number) => PAD.t + PH - (pct / 100) * PH;
  const tiers = [...policy.tiers].sort((a, b) => b.minHoursBefore - a.minHoursBefore);
  const zones = tiers.map((t, i) => ({
    ...t,
    upper: i === 0 ? span : tiers[i - 1].minHoursBefore,
  }));
  const closedFrom = tiers[tiers.length - 1]?.minHoursBefore ?? 0;
  const ticks = [0, 1, 2, 4, 8, 12, 24, 48, 72, 168, 336, 720].filter((h) => h <= span);
  const fromPointer = (clientX: number) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    const frac = Math.min(1, Math.max(0, (PAD.l + PW - px) / PW));
    onProbe(Math.round(frac * frac * span * 4) / 4);
  };
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${W} ${H}`}
      className="w-full touch-none select-none"
      role="img"
      aria-label={`Refund by hours before the show. ${describePolicy(policy)}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        fromPointer(e.clientX);
      }}
      onPointerMove={(e) => e.buttons && fromPointer(e.clientX)}
    >
      <defs>
        <pattern
          id="pol-hatch"
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <path d="M0 0v6" stroke="rgba(244,241,234,0.22)" strokeWidth="1.2" />
        </pattern>
      </defs>
      {[0, 50, 100].map((p) => (
        <g key={p}>
          <line x1={PAD.l} x2={PAD.l + PW} y1={y(p)} y2={y(p)} stroke="rgba(244,241,234,0.09)" />
          <text x={PAD.l + PW + 8} y={y(p) + 4} className="fill-ink-3 font-mono text-[10px]">
            {p}%
          </text>
        </g>
      ))}
      {zones.map((z, i) => (
        <g key={i}>
          <rect
            x={x(z.upper)}
            y={y(z.refundPercent)}
            width={Math.max(0, x(z.minHoursBefore) - x(z.upper))}
            height={PH - (y(z.refundPercent) - PAD.t)}
            className="fill-paper-3 transition-all duration-300"
          />
          <path
            d={`M${x(z.upper)} ${y(z.refundPercent)}H${x(z.minHoursBefore)}V${y(zones[i + 1]?.refundPercent ?? 0)}`}
            fill="none"
            stroke="#F4F1EA"
            strokeWidth="1.5"
            className="transition-all duration-300"
          />
          {x(z.minHoursBefore) - x(z.upper) > 70 && (
            <text
              x={x(z.upper) + 8}
              y={y(z.refundPercent) + 16}
              className="fill-ink font-mono text-[11px]"
            >
              {z.refundPercent}%{z.feePerTicketPaise ? ` −₹${z.feePerTicketPaise / 100}/tkt` : ""}
            </text>
          )}
        </g>
      ))}
      <rect
        x={x(closedFrom)}
        y={PAD.t}
        width={x(0) - x(closedFrom)}
        height={PH}
        fill="url(#pol-hatch)"
      />
      {x(0) - x(closedFrom) > 44 && (
        <text
          x={(x(closedFrom) + x(0)) / 2}
          y={PAD.t - 8}
          textAnchor="middle"
          className="fill-ink-3 font-mono text-[10px] tracking-[0.08em]"
        >
          CLOSED
        </text>
      )}
      <line x1={x(0)} x2={x(0)} y1={PAD.t - 14} y2={PAD.t + PH} stroke="#F3B65B" strokeWidth="2" />
      <text
        x={x(0)}
        y={PAD.t - 18}
        textAnchor="middle"
        className="fill-exit font-mono text-[10px] tracking-[0.08em]"
      >
        SHOW
      </text>
      <line x1={PAD.l} x2={PAD.l + PW} y1={PAD.t + PH} y2={PAD.t + PH} stroke="#F4F1EA" />
      {ticks.map((h) => (
        <g key={h}>
          <line x1={x(h)} x2={x(h)} y1={PAD.t + PH} y2={PAD.t + PH + 5} stroke="#F4F1EA" />
          <text
            x={x(h)}
            y={PAD.t + PH + 18}
            textAnchor="middle"
            className="fill-ink-3 font-mono text-[10px]"
          >
            {h === 0 ? "0" : h >= 48 ? `${h / 24}d` : `${h}h`}
          </text>
        </g>
      ))}
      <text x={PAD.l} y={H - 4} className="fill-ink-3 font-mono text-[10px] tracking-[0.08em]">
        ← EARLIER
      </text>
      <g
        className="cursor-ew-resize"
        style={{ transform: `translateX(${x(probe)}px)`, transition: "transform 80ms linear" }}
      >
        <line x1={0} x2={0} y1={PAD.t - 4} y2={PAD.t + PH} stroke="#F4F1EA" strokeDasharray="3 3" />
        <circle cx={0} cy={PAD.t - 4} r={6} fill="#F4F1EA" />
        <rect x={-14} y={PAD.t} width={28} height={PH} fill="transparent" />
      </g>
    </svg>
  );
}

export function PolicyVersions({
  versions,
  active,
  canWrite,
}: {
  versions: {
    version: number;
    note: string | null;
    by: string | null;
    at: string;
    summary: string;
  }[];
  active: number | null;
  canWrite: boolean;
}) {
  const { run, pending } = useAction();
  return (
    <Panel
      title="Versions"
      meta={active ? `Version ${active} is live` : "The original default is live"}
    >
      {versions.length === 0 ? (
        <p className="text-ink-2 text-[14px]">
          No saved versions yet. Publishing a change creates version 1.
        </p>
      ) : (
        <ol className="divide-rule flex flex-col divide-y">
          {versions.map((v) => (
            <li
              key={v.version}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 first:pt-0 last:pb-0"
            >
              <span className="font-mono text-[13px] tabular-nums">v{v.version}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px]">{v.note || v.summary}</span>
                <span className="text-ink-3 block text-[12.5px]">
                  {v.at}
                  {v.by ? ` · ${v.by}` : ""}
                </span>
              </span>
              {v.version === active ? (
                <Badge tone="go">Live</Badge>
              ) : (
                canWrite && (
                  <Btn
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() =>
                      confirm(
                        `Make version ${v.version} the live policy? New quotes use it at once.`,
                      ) &&
                      run(() => activatePolicyVersion(v.version), {
                        success: `Version ${v.version} is live.`,
                      })
                    }
                  >
                    Make live
                  </Btn>
                )
              )}
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
