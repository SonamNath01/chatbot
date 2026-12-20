"use client";
import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { dayMonth } from "@/lib/catalog/format";
import { fmt, type Locale } from "@/lib/i18n";
import type { SiteMessages } from "@/messages/site";
import { reportLost, trackLost, type FormState, type TrackState } from "./actions";
import { CopyCode } from "./copy-code";

type T = SiteMessages["more"]["lost"];
const select =
  "bg-fg/6 rim focus:shadow-[inset_0_0_0_1.5px_var(--color-fg)] h-12 w-full rounded-[14px] px-4 text-[16px] outline-none transition-shadow";

export function ReportLost({
  cinemas,
  today,
  t,
  copy,
}: {
  cinemas: { id: string; name: string }[];
  today: string;
  t: T;
  copy: { copy: string; copied: string };
}) {
  const [s, action, pending] = useActionState<FormState, FormData>(reportLost, { status: "idle" });
  const id = useId();
  const bad = (k: string) => (s.fields?.includes(k) ? t.invalid : null);
  if (s.status === "done" && s.ref)
    return (
      <div
        role="status"
        className="bg-sage/10 rounded-[18px] p-5 shadow-[inset_0_0_0_1px_rgb(166_211_160/0.3)]"
      >
        <p className="text-[16px] font-[600]">{fmt(t.done, { ref: s.ref })}</p>
        <div className="mt-4">
          <CopyCode code={s.ref} copy={copy.copy} copied={copy.copied} />
        </div>
      </div>
    );
  return (
    <form action={action} noValidate className="grid gap-4">
      <label className="grid gap-2 text-[14px] font-[560]">
        {t.cinema}
        <select name="cinemaId" required className={select} defaultValue={cinemas[0]?.id}>
          {cinemas.map((c) => (
            <option key={c.id} value={c.id} className="bg-bg-1">
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <Field
        id={`${id}-i`}
        name="item"
        label={t.item}
        placeholder={t.itemPh}
        required
        maxLength={80}
        error={bad("item")}
      />
      <Field id={`${id}-d`} name="details" label={t.details} maxLength={500} />
      <Field
        id={`${id}-w`}
        name="lostOn"
        type="date"
        label={t.date}
        required
        max={today}
        defaultValue={today}
        error={bad("lostOn")}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id={`${id}-n`}
          name="name"
          label={t.name}
          autoComplete="name"
          required
          error={bad("name")}
        />
        <Field
          id={`${id}-m`}
          name="mobile"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          label={t.mobile}
          required
          error={bad("mobile")}
        />
      </div>
      <label className="flex cursor-pointer items-start gap-3 text-[14.5px] leading-snug">
        <input
          type="checkbox"
          name="consent"
          required
          className="accent-amber mt-0.5 size-5 shrink-0"
          aria-invalid={!!s.fields?.includes("consent")}
        />
        <span className="text-fg-2">{t.consent}</span>
      </label>
      {s.fields?.includes("consent") && (
        <p role="alert" className="text-coral -mt-2 text-[14px]">
          {t.needConsent}
        </p>
      )}
      {s.status === "error" && (
        <p role="alert" className="text-coral text-[14px]">
          {t.error}
        </p>
      )}
      <Button type="submit" state={pending ? "loading" : "idle"} className="justify-self-start">
        {t.submit}
      </Button>
    </form>
  );
}

export function TrackLost({ t, locale }: { t: T; locale: Locale }) {
  const [s, action, pending] = useActionState<TrackState, FormData>(trackLost, { status: "idle" });
  const id = useId();
  return (
    <div>
      <form action={action} noValidate className="grid gap-4">
        <Field
          id={`${id}-r`}
          name="ref"
          label={t.ref}
          placeholder={t.refPh}
          required
          autoCapitalize="characters"
        />
        <Field id={`${id}-m`} name="mobile" type="tel" inputMode="tel" label={t.mobile} required />
        <Button
          type="submit"
          variant="outline"
          state={pending ? "loading" : "idle"}
          className="justify-self-start"
        >
          {t.track}
        </Button>
      </form>
      <div aria-live="polite">
        {(s.status === "missing" || s.status === "invalid") && (
          <p className="text-coral mt-4 text-[14.5px]">{t.notFound}</p>
        )}
        {s.status === "error" && <p className="text-coral mt-4 text-[14.5px]">{t.error}</p>}
        {s.status === "found" && (
          <div className="bg-bg-2 mt-5 rounded-[18px] p-5">
            <p className="text-fg-3 text-[13.5px] font-[600]">{s.ref}</p>
            <p className="mt-1 text-[17px] font-[650]">{s.item}</p>
            <p
              className={`mt-1 text-[15px] font-[620] ${s.state === "found" ? "text-sage" : "text-amber"}`}
            >
              {t.status[s.state as keyof T["status"]] ?? s.state}
            </p>
            <ol className="text-fg-2 mt-4 grid gap-2 text-[14px]">
              {s.timeline.map((x, i) => (
                <li key={i} className="flex gap-3">
                  <span className="text-fg-3 w-16 shrink-0 tabular-nums">
                    {dayMonth(x.at, locale)}
                  </span>
                  <span>
                    {t.status[x.status as keyof T["status"]] ?? x.status}
                    {x.note ? ` · ${x.note}` : ""}
                  </span>
                </li>
              ))}
            </ol>
            {s.state === "found" && <p className="text-fg-2 mt-4 text-[14.5px]">{t.collect}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
