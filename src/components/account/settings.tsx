"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Button, Chip, Field, toast, type ButtonState } from "@/components/ui";
import { fmt, LOCALE_NAMES, type Locale } from "@/lib/i18n";
import type { MyMaxData } from "@/lib/account/overview";
import type { AccountMessages } from "@/messages/account";
import { api } from "./api";
import { PushToggle } from "./push";

type Profile = MyMaxData["profile"];
type SeatKey = "aisle" | "middle" | "back" | "exit";
const CLASSES = ["classic", "prime", "recliner"] as const;
const SEATS: SeatKey[] = ["aisle", "middle", "back", "exit"];

export function Settings({
  data,
  locale,
  t,
}: {
  data: MyMaxData;
  locale: Locale;
  t: AccountMessages;
}) {
  const [profile, setProfile] = useState(data.profile);
  return (
    <aside className="mx-settings">
      <Prefs profile={profile} onSaved={setProfile} cinemas={data.cinemas} t={t} />
      <Stars profile={profile} onSaved={setProfile} t={t} />
      <Consent profile={profile} onSaved={setProfile} push={data.push} locale={locale} t={t} />
    </aside>
  );
}

const save = (patch: Record<string, unknown>) =>
  api<{ profile: Profile }>("/api/me/profile", "PATCH", patch);

function errorText(status: number, t: AccountMessages) {
  return status === 401
    ? t.errors.signIn
    : status === 429
      ? t.errors.rateLimited
      : t.errors.generic;
}

function Prefs({
  profile,
  onSaved,
  cinemas,
  t,
}: {
  profile: Profile;
  onSaved: (p: Profile) => void;
  cinemas: { id: string; name: string }[];
  t: AccountMessages;
}) {
  const p = t.prefs;
  const [name, setName] = useState(profile.name ?? "");
  const [email, setEmail] = useState(profile.email ?? "");
  const [language, setLanguage] = useState(profile.language);
  const [cinemaId, setCinemaId] = useState(profile.prefs.cinemaId ?? "");
  const [category, setCategory] = useState(profile.prefs.category ?? null);
  const [seats, setSeats] = useState(profile.prefs.seats ?? {});
  const [month, setMonth] = useState(profile.birthday?.slice(0, 2) ?? "");
  const [day, setDay] = useState(profile.birthday?.slice(3) ?? "");
  const [state, setState] = useState<ButtonState>("idle");
  const [error, setError] = useState<string | null>(null);
  const emailBad = !!email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailBad) return;
    setState("loading");
    setError(null);
    const r = await save({
      name: name.trim() || null,
      email: email.trim(),
      language,
      prefs: { cinemaId: cinemaId || null, category, seats },
      ...(!profile.birthday && month && day ? { birthday: `${month}-${day}` } : {}),
    });
    if (!r.ok) {
      setState("idle");
      return setError(errorText(r.status, t));
    }
    onSaved(r.json.profile);
    setState("success");
    toast({ title: p.saved, tone: "success" });
    setTimeout(() => setState("idle"), 1200);
  };

  return (
    <form noValidate onSubmit={submit} className="bk-card-panel flex flex-col gap-5">
      <div>
        <h2 className="bk-h3">{p.title}</h2>
        <p className="text-fg-3 mt-1.5 text-[14.5px]">{p.lede}</p>
      </div>
      <Field
        label={p.name}
        value={name}
        autoComplete="name"
        onChange={(e) => setName(e.target.value.slice(0, 80))}
      />
      <Field
        label={p.email}
        type="email"
        value={email}
        autoComplete="email"
        error={emailBad ? p.emailInvalid : null}
        onChange={(e) => setEmail(e.target.value.slice(0, 200))}
      />
      <label className="flex flex-col gap-2">
        <span className="text-fg-2 text-[14px] font-[560]">{p.cinema}</span>
        <select
          className="bk-select"
          value={cinemaId}
          onChange={(e) => setCinemaId(e.target.value)}
        >
          <option value="">{p.anyCinema}</option>
          {cinemas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-fg-2 mb-2 text-[14px] font-[560]">{p.category}</legend>
        <div className="mx-amounts">
          <Chip selected={!category} onClick={() => setCategory(null)}>
            {p.anyClass}
          </Chip>
          {CLASSES.map((c) => (
            <Chip key={c} selected={category === c} onClick={() => setCategory(c)}>
              {p.classes[c]}
            </Chip>
          ))}
        </div>
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-fg-2 mb-2 text-[14px] font-[560]">{p.seats}</legend>
        <div className="mx-amounts">
          {SEATS.map((k) => (
            <Chip
              key={k}
              selected={!!seats[k]}
              onClick={() => setSeats((s) => ({ ...s, [k]: !s[k] }))}
            >
              {p.seatOpts[k]}
            </Chip>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-2">
        <span className="text-fg-2 text-[14px] font-[560]">{p.language}</span>
        <select
          className="bk-select"
          value={language}
          onChange={(e) => setLanguage(e.target.value as Profile["language"])}
        >
          {(["en", "hi", "gu"] as const).map((l) => (
            <option key={l} value={l}>
              {LOCALE_NAMES[l]}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-col gap-2">
        <legend className="text-fg-2 mb-2 text-[14px] font-[560]">{p.birthday}</legend>
        <div className="flex gap-2">
          <select
            aria-label={p.month}
            className="bk-select"
            value={month}
            disabled={!!profile.birthday}
            onChange={(e) => setMonth(e.target.value)}
          >
            <option value="">{p.month}</option>
            {Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).map((m) => (
              <option key={m} value={m}>
                {new Date(2024, Number(m) - 1, 1).toLocaleString("en-IN", { month: "long" })}
              </option>
            ))}
          </select>
          <select
            aria-label={p.day}
            className="bk-select"
            value={day}
            disabled={!!profile.birthday}
            onChange={(e) => setDay(e.target.value)}
          >
            <option value="">{p.day}</option>
            {Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, "0")).map((d) => (
              <option key={d} value={d}>
                {Number(d)}
              </option>
            ))}
          </select>
        </div>
        <p className="text-fg-3 text-sm">{profile.birthday ? p.birthdayLocked : p.birthdayHint}</p>
      </fieldset>
      {error && (
        <p role="alert" className="bk-alert my-0!">
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="accent"
        size="lg"
        state={state}
        className="w-full sm:w-auto sm:justify-self-start"
      >
        {p.save}
      </Button>
    </form>
  );
}

function Stars({
  profile,
  onSaved,
  t,
}: {
  profile: Profile;
  onSaved: (p: Profile) => void;
  t: AccountMessages;
}) {
  const s = t.stars;
  const [q, setQ] = useState("");
  const [results, setResults] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const term = q.trim();
    const n = ++seq.current;
    const timer = setTimeout(async () => {
      if (term.length < 2) return setResults(null);
      const r = await api<{ stars: { name: string }[] }>(
        `/api/me/stars?q=${encodeURIComponent(term)}`,
        "GET",
      );
      if (n === seq.current) setResults(r.ok ? r.json.stars.map((s) => s.name) : []);
    }, 250);
    return () => clearTimeout(timer);
  }, [q]);

  const update = async (follows: string[]) => {
    setBusy(true);
    const r = await save({ follows });
    setBusy(false);
    if (!r.ok) return toast({ title: errorText(r.status, t), tone: "error" });
    onSaved(r.json.profile);
  };

  return (
    <section className="bk-card-panel" aria-busy={busy || undefined}>
      <div>
        <h2 className="bk-h3">{s.title}</h2>
        <p className="text-fg-3 mt-1.5 text-[14.5px]">{s.lede}</p>
      </div>
      <Field
        label={s.search}
        type="search"
        value={q}
        autoComplete="off"
        onChange={(e) => setQ(e.target.value.slice(0, 60))}
      />
      {results && (
        <div className="mx-tags" aria-live="polite">
          {results.length ? (
            results
              .filter((n) => !profile.follows.includes(n))
              .map((n) => (
                <Chip key={n} disabled={busy} onClick={() => update([...profile.follows, n])}>
                  + {n}
                </Chip>
              ))
          ) : (
            <p className="text-fg-3 text-sm">{s.none}</p>
          )}
        </div>
      )}
      <p className="text-fg-2 mt-6 text-[14px] font-[560]">{s.following}</p>
      {profile.follows.length ? (
        <div className="mx-tags">
          {profile.follows.map((n) => (
            <Chip
              key={n}
              selected
              disabled={busy}
              aria-label={fmt(s.remove, { name: n })}
              onClick={() => update(profile.follows.filter((x) => x !== n))}
            >
              {n}
              <svg
                viewBox="0 0 24 24"
                className="size-3.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                aria-hidden
              >
                <path d="M6 6l12 12M18 6 6 18" strokeLinecap="round" />
              </svg>
            </Chip>
          ))}
        </div>
      ) : (
        <p className="text-fg-3 mt-2 text-sm">{s.empty}</p>
      )}
    </section>
  );
}

function Consent({
  profile,
  onSaved,
  push,
  locale,
  t,
}: {
  profile: Profile;
  onSaved: (p: Profile) => void;
  push: boolean;
  locale: Locale;
  t: AccountMessages;
}) {
  const c = t.consent;
  const [busy, setBusy] = useState<string | null>(null);
  const flip = async (k: "offers" | "personal") => {
    setBusy(k);
    const r = await save({ consents: { [k]: !profile.consents[k] } });
    setBusy(null);
    if (!r.ok) return toast({ title: errorText(r.status, t), tone: "error" });
    onSaved(r.json.profile);
  };
  return (
    <section className="bk-card-panel">
      <div>
        <h2 className="bk-h3">{c.title}</h2>
        <p className="text-fg-3 mt-1.5 text-[14.5px]">{c.lede}</p>
      </div>
      <div>
        {(
          [
            ["offers", c.offers, c.offersBody],
            ["personal", c.personal, c.personalBody],
          ] as const
        ).map(([k, label, body]) => (
          <div key={k} className="mx-row">
            <div>
              <b id={`consent-${k}`}>{label}</b>
              <small>{body}</small>
            </div>
            <button
              type="button"
              role="switch"
              className="mx-toggle"
              aria-labelledby={`consent-${k}`}
              aria-checked={!!profile.consents[k]}
              aria-busy={busy === k || undefined}
              disabled={!!busy}
              onClick={() => flip(k)}
            />
          </div>
        ))}
        <PushToggle ready={push} t={t} />
      </div>
      <Link
        href={`/${locale}/privacy`}
        className="text-fg-2 hover:text-fg decoration-fg/40 mt-4 inline-block text-[14.5px] underline underline-offset-4"
      >
        {c.privacy}
      </Link>
    </section>
  );
}
