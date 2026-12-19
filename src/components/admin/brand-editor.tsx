"use client";
import Link from "next/link";
import { useState } from "react";
import { saveBrand } from "@/app/admin/(panel)/brand/actions";
import type { Brand } from "@/lib/admin/site-settings";
import { Btn, Checkbox, Field, Input, Panel } from "./ui";
import { useAction } from "./use-action";

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return 21;
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

const COLOURS = [
  { key: "accent", label: "Accent", hint: "Buttons, highlights, the seat you picked" },
  { key: "accentInk", label: "Text on accent", hint: "Words on accent buttons" },
  { key: "background", label: "Background", hint: "The page" },
  { key: "text", label: "Text", hint: "Headlines and body copy" },
] as const;

export function BrandEditor({
  value,
  defaults,
  canWrite,
}: {
  value: Brand;
  defaults: Brand;
  canWrite: boolean;
}) {
  const [b, setB] = useState(value);
  const { run, pending, fields } = useAction();
  const dirty = JSON.stringify(b) !== JSON.stringify(value);
  const checks = [
    { label: "Text on background", ratio: contrast(b.text, b.background) },
    { label: "Text on accent", ratio: contrast(b.accentInk, b.accent) },
  ];

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="flex flex-col gap-6">
        <Panel title="Colours">
          <div className="grid gap-5 sm:grid-cols-2">
            {COLOURS.map((c) => (
              <Field key={c.key} label={c.label} hint={c.hint} error={fields[c.key]}>
                <span className="flex items-center gap-2">
                  <input
                    type="color"
                    aria-label={`${c.label} picker`}
                    value={b[c.key]}
                    disabled={!canWrite}
                    onChange={(e) => setB({ ...b, [c.key]: e.target.value })}
                    className="border-rule-strong size-10 shrink-0 cursor-pointer rounded-xs border bg-transparent p-0.5"
                  />
                  <Input
                    value={b[c.key]}
                    maxLength={7}
                    disabled={!canWrite}
                    onChange={(e) => setB({ ...b, [c.key]: e.target.value.trim() })}
                    className="font-mono"
                  />
                </span>
              </Field>
            ))}
          </div>
          <ul className="border-rule mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t pt-4 text-[13px]">
            {checks.map((c) => (
              <li key={c.label} className={c.ratio < 4.5 ? "text-caution" : "text-ink-2"}>
                {c.label}: <span className="font-mono tabular-nums">{c.ratio.toFixed(1)}:1</span>
                {c.ratio < 4.5 ? " · too faint to read, aim for 4.5" : " · readable"}
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Logo and Maxi">
          <div className="flex flex-col gap-5">
            <Field
              label="Logo image"
              hint="An https:// link or a /path. Replaces the Max Cinema wordmark in the header and footer. Leave empty for the wordmark."
              error={fields.logoUrl}
            >
              <Input
                value={b.logoUrl}
                placeholder="https://…/logo.svg"
                disabled={!canWrite}
                onChange={(e) => setB({ ...b, logoUrl: e.target.value })}
              />
            </Field>
            <Checkbox
              label="Show Maxi, the mascot, in the chat"
              checked={b.mascot}
              disabled={!canWrite}
              onChange={(e) => setB({ ...b, mascot: e.target.checked })}
            />
            <p className="text-ink-3 text-[13px]">
              Maxi&apos;s greeting is set per language in{" "}
              <Link href="/admin/bot" className="text-ink underline underline-offset-4">
                Bot settings
              </Link>
              .
            </p>
          </div>
        </Panel>
        {canWrite && (
          <div className="flex items-center justify-end gap-2">
            {dirty && <span className="text-caution mr-auto text-[13px]">Unsaved changes</span>}
            <Btn variant="ghost" disabled={pending} onClick={() => setB(defaults)}>
              Back to Max Cinema defaults
            </Btn>
            <Btn
              variant="primary"
              disabled={!dirty || pending}
              onClick={() =>
                run(() => saveBrand(b), { success: "Brand saved. The site uses it now." })
              }
            >
              {pending ? "Saving…" : "Save brand"}
            </Btn>
          </div>
        )}
      </div>
      <aside aria-label="Preview" className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start">
        <p className="micro text-ink-2">Preview</p>
        <div
          className="rounded-card overflow-hidden border border-white/10"
          style={{ background: b.background, color: b.text }}
        >
          <div className="flex items-center justify-between px-5 py-4">
            {b.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- admin-entered URL, previewed as-is
              <img src={b.logoUrl} alt="Logo" className="h-6 w-auto max-w-[140px] object-contain" />
            ) : (
              <span className="text-[17px] font-[760] tracking-[-0.035em]">Max Cinema</span>
            )}
            <span className="text-[13px] opacity-70">Films · Cinemas · Offers</span>
          </div>
          <div className="flex flex-col gap-3 px-5 pt-6 pb-6">
            <p className="text-[26px] leading-tight font-[700] tracking-[-0.02em]">
              Dune: Part Three
            </p>
            <p className="text-[14px] opacity-70">Tonight at Vesu · Vistara · 19:50</p>
            <span className="flex gap-2">
              <span
                className="rounded-full px-4 py-2 text-[14px] font-[620]"
                style={{ background: b.accent, color: b.accentInk }}
              >
                Book seats
              </span>
              <span
                className="rounded-full border px-4 py-2 text-[14px]"
                style={{ borderColor: `${b.text}33` }}
              >
                Trailer
              </span>
            </span>
            {b.mascot && (
              <span className="mt-3 flex items-center gap-2 text-[13px]">
                <span
                  aria-hidden
                  className="grid size-7 place-items-center rounded-full font-[700]"
                  style={{ background: b.accent, color: b.accentInk }}
                >
                  M
                </span>
                Maxi is here to help
              </span>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
