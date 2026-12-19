"use client";
import { useState } from "react";
import { saveBotSettings, setAiEnabled } from "@/app/admin/(panel)/bot/actions";
import type { BotSettings } from "@/lib/types";
import { DayPicker } from "./pricing-manager";
import { Switch } from "./pricing-switch";
import { Badge, Btn, Field, Input, Textarea, cx } from "./ui";
import { useAction } from "./use-action";

const LANGS = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "gu", label: "ગુજરાતી" },
] as const;

export function BotSettingsForm({
  settings,
  canWrite,
  openNow,
}: {
  settings: BotSettings;
  canWrite: boolean;
  openNow: boolean;
}) {
  const [s, setS] = useState(settings);
  const { run, pending, fields } = useAction();
  const dirty = JSON.stringify(s) !== JSON.stringify(settings);
  const set = <K extends keyof BotSettings>(k: K, v: BotSettings[K]) =>
    setS((x) => ({ ...x, [k]: v }));

  return (
    <section aria-labelledby="bot-settings" className="flex flex-col gap-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="bot-settings" className="font-display text-[32px] leading-none">
          The assistant
        </h2>
        {!canWrite && <Badge>Read only</Badge>}
      </div>

      <div>
        <p className="micro text-ink-3 mb-3">01 · First words</p>
        <div className="border-rule bg-rule grid gap-px border lg:grid-cols-3">
          {LANGS.map((l) => (
            <div key={l.id} className="bg-paper flex flex-col gap-3 p-4">
              <label htmlFor={`greet-${l.id}`} className="micro text-ink-2 flex justify-between">
                <span>{l.label}</span>
                <span
                  className={cx(
                    "tabular-nums",
                    s.greeting[l.id].length > 260 ? "text-exit-ink" : "text-ink-3",
                  )}
                >
                  {s.greeting[l.id].length}/280
                </span>
              </label>
              <Textarea
                id={`greet-${l.id}`}
                lang={l.id}
                value={s.greeting[l.id]}
                maxLength={280}
                disabled={!canWrite}
                aria-invalid={!!fields[`greeting.${l.id}`]}
                onChange={(e) => set("greeting", { ...s.greeting, [l.id]: e.target.value })}
                className="min-h-28"
              />
              {fields[`greeting.${l.id}`] && (
                <p role="alert" className="text-exit-ink text-[12px]">
                  {fields[`greeting.${l.id}`]}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-2">
        <div>
          <p className="micro text-ink-3 mb-3">02 · Box office hours</p>
          <div className="border-rule flex flex-col gap-4 border p-4">
            <div className="flex items-center gap-2 text-[14px]">
              <span
                aria-hidden
                className={cx("size-2 rounded-full", openNow ? "bg-go" : "bg-ink-3")}
              />
              {openNow
                ? "Staff are on now. Hand-offs go to the inbox."
                : "Closed now. Guests leave a callback number."}
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Opens" htmlFor="wh-open" error={fields["workingHours.open"]}>
                <Input
                  id="wh-open"
                  type="time"
                  value={s.workingHours.open}
                  disabled={!canWrite}
                  onChange={(e) => set("workingHours", { ...s.workingHours, open: e.target.value })}
                  className="font-mono"
                />
              </Field>
              <Field
                label="Closes"
                htmlFor="wh-close"
                error={fields["workingHours.close"]}
                hint={
                  s.workingHours.close < s.workingHours.open ? "Runs past midnight." : undefined
                }
              >
                <Input
                  id="wh-close"
                  type="time"
                  value={s.workingHours.close}
                  disabled={!canWrite}
                  onChange={(e) =>
                    set("workingHours", { ...s.workingHours, close: e.target.value })
                  }
                  className="font-mono"
                />
              </Field>
            </div>
            <div>
              <p className="micro text-ink-2 mb-1.5">Days</p>
              <DayPicker
                value={s.workingHours.days}
                disabled={!canWrite}
                onChange={(days) => set("workingHours", { ...s.workingHours, days })}
              />
              {fields["workingHours.days"] && (
                <p role="alert" className="text-exit-ink mt-1.5 text-[12px]">
                  {fields["workingHours.days"]}
                </p>
              )}
            </div>
          </div>
        </div>

        <div>
          <p className="micro text-ink-3 mb-3">03 · Features</p>
          <ul className="border-rule flex flex-col border">
            <Toggle
              title="Voice"
              body="Guests can talk to the assistant on the website and hear it reply."
              checked={s.voiceEnabled}
              disabled={!canWrite}
              onChange={(v) => set("voiceEnabled", v)}
            />
            <Toggle
              title="Hand-off to staff"
              body="The assistant can bring in a person from the box office when it's stuck or asked."
              checked={s.handoffEnabled}
              disabled={!canWrite}
              onChange={(v) => set("handoffEnabled", v)}
            />
            <li className="flex items-center justify-between gap-4 p-4">
              <label htmlFor="tok" className="flex flex-col gap-1">
                <span className="text-[15px] font-medium">Token budget</span>
                <span className="text-ink-3 text-[13px]">
                  Per conversation. Past it, the assistant summarises and keeps going.
                </span>
              </label>
              <Input
                id="tok"
                type="number"
                min={5000}
                max={500000}
                step={1000}
                value={s.tokenBudget}
                disabled={!canWrite}
                aria-invalid={!!fields.tokenBudget}
                onChange={(e) => set("tokenBudget", Number(e.target.value))}
                className="w-32! shrink-0 text-right font-mono"
              />
            </li>
          </ul>
        </div>
      </div>

      {canWrite && (
        <div className="border-rule flex items-center justify-end gap-2 border-t pt-4">
          {dirty && <span className="micro text-caution mr-auto">Unsaved changes</span>}
          <Btn variant="ghost" disabled={!dirty || pending} onClick={() => setS(settings)}>
            Reset
          </Btn>
          <Btn
            variant="primary"
            disabled={!dirty || pending}
            onClick={() =>
              run(() => saveBotSettings(s), { success: "The assistant has its new script." })
            }
          >
            {pending ? "Saving…" : "Save settings"}
          </Btn>
        </div>
      )}
    </section>
  );
}

function Toggle({
  title,
  body,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  body: string;
  checked: boolean;
  disabled: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <li className="border-rule flex items-center justify-between gap-4 border-b p-4">
      <div className="flex flex-col gap-1">
        <span className="text-[15px] font-medium">{title}</span>
        <span className="text-ink-3 text-[13px]">{body}</span>
      </div>
      <Switch
        checked={checked}
        label={title}
        disabled={disabled}
        onClick={() => onChange(!checked)}
      />
    </li>
  );
}

export function AiSwitch({ on, canWrite }: { on: boolean; canWrite: boolean }) {
  const { run, pending } = useAction();
  return (
    <section
      aria-labelledby="ai-switch"
      className={cx(
        "rounded-card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between",
        on ? "bg-paper-2" : "bg-exit-wash",
      )}
    >
      <div className="flex flex-col gap-1.5">
        <h2 id="ai-switch" className="flex items-center gap-2 text-[17px] font-semibold">
          <span aria-hidden className={cx("size-2.5 rounded-full", on ? "bg-go" : "bg-exit")} />
          {on ? "AI answers are on" : "AI answers are off"}
        </h2>
        <p className="text-ink-2 max-w-2xl text-[14px]">
          {on
            ? "Maxi uses the AI model for free-text questions. Turn it off if answers go wrong or costs spike: quick-help mode keeps buttons, FAQ answers, bookings and hand-offs working."
            : "Maxi is in quick-help mode. Guests still get buttons, FAQ answers, bookings, cancellations and the box office. No AI calls are made."}
        </p>
      </div>
      {canWrite && (
        <Btn
          variant={on ? "danger" : "primary"}
          disabled={pending}
          className="shrink-0"
          onClick={() =>
            run(() => setAiEnabled(!on), {
              success: on ? "AI is off. Quick-help mode is answering." : "AI is back on.",
            })
          }
        >
          {pending ? "Switching…" : on ? "Turn AI off" : "Turn AI back on"}
        </Btn>
      )}
    </section>
  );
}
