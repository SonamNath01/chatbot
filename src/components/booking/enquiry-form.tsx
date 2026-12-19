"use client";
import { useState } from "react";
import { fmt } from "@/lib/i18n";
import type { BookingMessages } from "@/messages/booking";
import { Field, toast } from "@/components/ui";

type Kind = "birthday" | "school" | "company" | "private" | "corporate_bulk";
const KINDS: Kind[] = ["private", "birthday", "school", "company", "corporate_bulk"];
const PHONE = /^(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/** Private screening, party and bulk-ticket enquiries, sent to the sales team. */
export function EnquiryForm({
  cinemas,
  t,
}: {
  cinemas: { id: string; name: string }[];
  t: BookingMessages["extra"];
}) {
  const [f, setF] = useState({
    kind: "private" as Kind,
    cinemaId: "",
    name: "",
    phone: "",
    email: "",
    company: "",
    gstin: "",
    date: "",
    guests: "",
    message: "",
  });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ref, setRef] = useState<string | null>(null);
  const set =
    (k: keyof typeof f) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setF((x) => ({ ...x, [k]: e.target.value }));
  const bulk = f.kind === "corporate_bulk";
  const err = {
    name: f.name.trim().length < 2 ? t.name : null,
    phone: !PHONE.test(f.phone.trim()) ? t.phone : null,
    company: bulk && f.company.trim().length < 2 ? t.company : null,
    gstin: f.gstin && !GSTIN.test(f.gstin) ? t.gstin : null,
    guests: bulk && Number(f.guests) <= 10 ? t.bulkNote : null,
  };
  const bad = Object.values(err).some(Boolean);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (bad) return;
    setBusy(true);
    const r = await fetch("/api/booking-enquiries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...f,
        cinemaId: f.cinemaId || null,
        guests: f.guests ? Number(f.guests) : null,
      }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    setBusy(false);
    if (!r?.ok) return toast({ title: j?.error?.message ?? t.linkInvalid, tone: "error" });
    setRef(j.ref);
  };

  if (ref)
    return (
      <p role="status" className="bk-trust mt-10 max-w-2xl text-[16px]">
        {fmt(t.sent, { ref })}
      </p>
    );

  return (
    <form className="bk-enquiry" onSubmit={submit} noValidate>
      <fieldset>
        <legend>{t.kindLabel}</legend>
        <div className="bk-best-cats flex-wrap">
          {KINDS.map((k) => (
            <button
              key={k}
              type="button"
              className="bk-pill"
              aria-pressed={f.kind === k}
              onClick={() => setF((x) => ({ ...x, kind: k }))}
            >
              {t.kinds[k]}
            </button>
          ))}
        </div>
        {bulk && <p className="text-fg-3 mt-3 text-sm">{t.bulkNote}</p>}
      </fieldset>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="grid gap-2">
          <span className="text-fg-2 text-[14px] font-[560]">{t.cinema}</span>
          <select className="bk-select" value={f.cinemaId} onChange={set("cinemaId")}>
            <option value="">{t.anyCinema}</option>
            {cinemas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <Field label={t.date} type="date" value={f.date} onChange={set("date")} />
        <Field
          label={t.guests}
          type="number"
          inputMode="numeric"
          min={1}
          max={2000}
          value={f.guests}
          onChange={set("guests")}
          error={tried ? err.guests : null}
        />
        <Field
          label={t.name}
          autoComplete="name"
          value={f.name}
          onChange={set("name")}
          error={tried ? err.name : null}
        />
        <Field
          label={t.phone}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={f.phone}
          onChange={set("phone")}
          error={tried ? err.phone : null}
        />
        <Field
          label={t.email}
          type="email"
          autoComplete="email"
          value={f.email}
          onChange={set("email")}
        />
        {(bulk || f.kind === "company") && (
          <>
            <Field
              label={t.company}
              autoComplete="organization"
              value={f.company}
              onChange={set("company")}
              error={tried ? err.company : null}
            />
            <Field
              label={t.gstin}
              value={f.gstin}
              onChange={(e) =>
                setF((x) => ({
                  ...x,
                  gstin: e.target.value
                    .toUpperCase()
                    .replace(/[^0-9A-Z]/g, "")
                    .slice(0, 15),
                }))
              }
              error={tried ? err.gstin : null}
            />
          </>
        )}
      </div>
      <label className="grid gap-2">
        <span className="text-fg-2 text-[14px] font-[560]">{t.message}</span>
        <textarea
          className="bk-textarea"
          rows={4}
          maxLength={1000}
          value={f.message}
          onChange={set("message")}
        />
      </label>
      <button
        type="submit"
        className="bk-cta w-auto! self-start"
        aria-busy={busy || undefined}
        disabled={busy}
      >
        {busy && (
          <span className="bk-dots" aria-hidden>
            <i />
            <i />
            <i />
          </span>
        )}
        {t.send}
      </button>
    </form>
  );
}
