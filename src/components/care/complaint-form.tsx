"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, type ButtonState } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/components/ui/cn";
import { Field } from "@/components/ui/field";
import { useStillCut } from "@/components/ui/use-reduced-motion";
import { CATEGORIES, type Category } from "@/lib/care/rules";
import type { Locale } from "@/lib/i18n";
import type { CareMessages } from "@/messages/care";
import { Alert, Card, dateIN, fill, humanFetch, TextArea, Toggle } from "./ui";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX = 5 * 1024 * 1024;
const PHONE = /^(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

interface Done {
  ref: string;
  token: string;
  expectedBy: string;
  anonymous: boolean;
}

export function ComplaintForm({
  t,
  locale,
  cinemas,
  safety,
}: {
  t: CareMessages;
  locale: Locale;
  cinemas: { id: string; name: string }[];
  safety?: boolean;
}) {
  const c = t.complain;
  const still = useStillCut();
  const [category, setCategory] = useState<Category | null>(safety ? "safety" : null);
  const [description, setDescription] = useState("");
  const [bookingCode, setBookingCode] = useState("");
  const [cinemaId, setCinemaId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [state, setState] = useState<ButtonState>("idle");
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => () => photos.forEach((p) => URL.revokeObjectURL(p.url)), [photos]);
  useEffect(() => {
    if (done) doneRef.current?.focus();
  }, [done]);

  const addPhotos = (files: FileList | null) => {
    if (!files) return;
    const next = [...photos];
    for (const f of Array.from(files)) {
      if (next.length >= 3) return setErrors((e) => ({ ...e, photos: c.errors.tooMany }));
      if (!TYPES.includes(f.type) || f.size > MAX)
        return setErrors((e) => ({ ...e, photos: c.errors.photo }));
      next.push({ file: f, url: URL.createObjectURL(f) });
    }
    setErrors(({ photos: _, ...rest }) => rest);
    setPhotos(next);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFailure(null);
    const anon = safety && anonymous;
    const errs: Record<string, string> = {};
    if (!category) errs.category = c.errors.category;
    if (description.trim().length < 10) errs.description = c.errors.describe;
    if (!anon) {
      if (phone && !PHONE.test(phone.trim())) errs.phone = c.errors.phone;
      if (email && !EMAIL.test(email.trim())) errs.email = c.errors.email;
      if (!phone.trim() && !email.trim()) errs.phone = c.errors.contact;
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setState("loading");
    const form = new FormData();
    form.set("category", category!);
    form.set("description", description.trim());
    form.set("locale", locale);
    form.set("anonymous", String(!!anon));
    if (!anon) {
      if (bookingCode.trim()) form.set("bookingCode", bookingCode.trim());
      if (name.trim()) form.set("name", name.trim());
      if (phone.trim()) form.set("phone", phone.trim());
      if (email.trim()) form.set("email", email.trim());
    }
    if (cinemaId) form.set("cinemaId", cinemaId);
    for (const p of photos) form.append("photo", p.file);
    try {
      const r = await humanFetch("/api/complaints", { method: "POST", body: form });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        setState("idle");
        return setFailure(
          r.status === 429 || r.status === 428
            ? c.errors.rateLimited
            : r.status === 415 || r.status === 413
              ? c.errors.photo
              : c.errors.generic,
        );
      }
      setState("success");
      setDone({ ref: j.ref, token: j.token, expectedBy: j.expectedBy, anonymous: j.anonymous });
    } catch {
      setState("idle");
      setFailure(c.errors.generic);
    }
  };

  const reset = () => {
    setDone(null);
    setState("idle");
    setDescription("");
    setBookingCode("");
    setPhotos([]);
    setCategory(safety ? "safety" : null);
  };

  const rise = still
    ? {}
    : {
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] as const },
      };

  if (done)
    return (
      <motion.div {...rise}>
        <Card className="flex flex-col gap-5" data-testid="complaint-done">
          <h2 ref={doneRef} tabIndex={-1} className="text-fg-2 text-[16px] font-[560] outline-none">
            {safety ? t.safety.doneTitle : c.doneTitle}
          </h2>
          {safety && (
            <p className="text-fg-2 -mt-3 text-[15px]">
              {done.anonymous ? t.safety.doneAnon : t.safety.doneBody}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <p
              className="text-[clamp(30px,4.4vw,52px)] leading-none font-[800] tracking-[-0.03em] [font-stretch:120%] tabular-nums"
              data-testid="complaint-ref"
            >
              {done.ref}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                navigator.clipboard?.writeText(done.ref).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                });
              }}
            >
              {copied ? c.copied : c.copy}
            </Button>
          </div>
          {!done.anonymous && <p className="text-fg-2 max-w-[52ch] text-[15.5px]">{c.doneBody}</p>}
          {!safety && (
            <p className="text-amber text-[15px] font-[600]">
              {fill(c.expected, { date: dateIN(done.expectedBy, locale) })}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            {!done.anonymous && (
              <Link
                href={`/${locale}/track?ref=${done.ref}&t=${done.token}`}
                className="bg-fg inline-flex h-12 items-center rounded-full px-6 text-[15.5px] font-[620] text-[#0d0c0b] transition-[background-color,transform] hover:bg-white active:scale-[0.96]"
              >
                {c.track}
              </Link>
            )}
            <Button variant="outline" onClick={reset}>
              {c.another}
            </Button>
          </div>
        </Card>
      </motion.div>
    );

  const anon = safety && anonymous;
  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-7"
      aria-label={safety ? t.safety.title : c.title}
    >
      {!safety && (
        <fieldset>
          <legend className="text-fg-2 mb-3 text-[14px] font-[560]">{c.category}</legend>
          <div className="flex flex-wrap gap-2" role="group">
            {CATEGORIES.map((k) => (
              <Chip key={k} selected={category === k} onClick={() => setCategory(k)}>
                {t.categories[k]}
              </Chip>
            ))}
          </div>
          {errors.category && (
            <p role="alert" className="text-coral mt-2 text-sm">
              {errors.category}
            </p>
          )}
          <AnimatePresence>
            {category === "safety" && (
              <motion.p
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="text-fg-2 mt-3 overflow-hidden text-[14.5px]"
              >
                {c.safetyNote}:{" "}
                <Link
                  href={`/${locale}/safety`}
                  className="text-amber underline-offset-4 hover:underline"
                >
                  {c.safetyLink}
                </Link>
              </motion.p>
            )}
          </AnimatePresence>
        </fieldset>
      )}

      {safety && (
        <div className="bg-fg/5 flex items-start justify-between gap-4 rounded-[18px] p-4">
          <div>
            <p className="text-[15.5px] font-[620]">{t.safety.anonymous}</p>
            <p className="text-fg-3 mt-1 text-[14px]">{t.safety.anonymousHint}</p>
          </div>
          <Toggle checked={anonymous} onChange={setAnonymous} label={t.safety.anonymous} />
        </div>
      )}

      <TextArea
        label={safety ? t.safety.describe : c.describe}
        hint={c.describeHint}
        value={description}
        maxLength={4000}
        onChange={(e) => setDescription(e.target.value)}
        error={errors.description}
      />

      <div className={cn("grid gap-5", !anon && "sm:grid-cols-2")}>
        {!anon && !safety && (
          <Field
            label={c.booking}
            hint={c.bookingHint}
            value={bookingCode}
            autoCapitalize="characters"
            maxLength={12}
            onChange={(e) => setBookingCode(e.target.value.toUpperCase())}
          />
        )}
        <div className="flex flex-col gap-2">
          <label htmlFor="care-cinema" className="text-fg-2 text-[14px] font-[560]">
            {c.cinema}
          </label>
          <select
            id="care-cinema"
            value={cinemaId}
            onChange={(e) => setCinemaId(e.target.value)}
            className="bg-fg/6 rim h-12 rounded-[14px] px-4 text-[16px] outline-none focus:shadow-[inset_0_0_0_1.5px_var(--color-fg)]"
          >
            <option value="">{c.anyCinema}</option>
            {cinemas.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!anon && (
        <div className="flex flex-col gap-5">
          <Field
            label={c.name}
            value={name}
            autoComplete="name"
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              label={c.phone}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              maxLength={16}
              onChange={(e) => setPhone(e.target.value)}
              error={errors.phone}
              hint={errors.phone ? undefined : c.contactHint}
            />
            <Field
              label={c.email}
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              maxLength={200}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
            />
          </div>
        </div>
      )}

      {!safety && (
        <div>
          <p className="text-fg-2 text-[14px] font-[560]">{c.photos}</p>
          <p className="text-fg-3 mt-1 text-sm">{c.photosHint}</p>
          <div className="mt-3 flex flex-wrap gap-3">
            {photos.map((p, i) => (
              <div
                key={p.url}
                className="rim group relative size-24 overflow-hidden rounded-[14px]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="size-full object-cover" />
                <button
                  type="button"
                  aria-label={`${c.removePhoto} ${i + 1}`}
                  onClick={() => setPhotos(photos.filter((x) => x !== p))}
                  className="material absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full transition-transform hover:scale-105 active:scale-90"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
            ))}
            {photos.length < 3 && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="rim bg-fg/5 hover:bg-fg/10 text-fg-2 hover:text-fg flex size-24 flex-col items-center justify-center gap-1.5 rounded-[14px] text-[13px] font-[560] transition-[background-color,color,transform] active:scale-[0.96]"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
                {c.addPhoto}
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept={TYPES.join(",")}
              multiple
              hidden
              aria-label={c.addPhoto}
              data-testid="complaint-photo"
              onChange={(e) => {
                addPhotos(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
          {errors.photos && (
            <p role="alert" className="text-coral mt-2 text-sm">
              {errors.photos}
            </p>
          )}
        </div>
      )}

      {failure && <Alert>{failure}</Alert>}
      <Button
        type="submit"
        variant={safety ? "accent" : "primary"}
        size="lg"
        state={state}
        className="self-start"
      >
        {safety ? t.safety.submit : c.submit}
      </Button>
    </form>
  );
}
