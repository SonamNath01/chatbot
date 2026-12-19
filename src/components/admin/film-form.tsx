"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Poster } from "@/components/poster";
import { Dialog } from "@/components/ui/dialog";
import { removeFilm, saveFilm, type FilmInput } from "@/app/admin/(panel)/films/actions";
import { Btn, Checkbox, Field, Input, Select, Textarea, cx, inputClass } from "./ui";
import { useAction } from "./use-action";

export type FilmFormValue = Omit<FilmInput, "posterUrl" | "backdropUrl" | "trailerUrl"> & {
  posterUrl: string;
  backdropUrl: string;
  trailerUrl: string;
};
type Film = FilmFormValue;

const MOTIFS = [
  "circle",
  "horizon",
  "grid",
  "figure",
  "stripes",
  "stack",
  "orbit",
  "window",
] as const;
const CERTS = ["U", "UA7+", "UA13+", "UA16+", "A"] as const;
const FORMATS = ["2d", "3d", "vistara", "rumble", "laser"] as const;
const STATUSES = [
  ["now_showing", "Now showing"],
  ["coming_soon", "Coming soon"],
  ["archived", "Archived"],
] as const;
const LANGS = [
  "Hindi",
  "Gujarati",
  "English",
  "Tamil",
  "Telugu",
  "Marathi",
  "Malayalam",
  "Kannada",
  "Bengali",
  "Punjabi",
];

const EMPTY_FILM: Film = {
  slug: "",
  title: "",
  titleLocal: { hi: "", gu: "" },
  aliases: [],
  tagline: "",
  synopsis: { en: "", hi: "", gu: "" },
  genres: [],
  originalLanguage: "Hindi",
  runtimeMin: 120,
  certificate: "UA13+",
  releaseDate: "",
  status: "coming_soon",
  isReRelease: false,
  cast: [],
  crew: [{ name: "", job: "Director" }],
  palette: { ground: "#1C2B3A", ink: "#F2EFE9", accent: "#C8231B", motif: "circle" },
  posterUrl: "",
  backdropUrl: "",
  trailerUrl: "",
  languages: [{ language: "Hindi", dubbed: false, subtitles: "" }],
  formats: ["2d"],
};

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .replace(/^-|-$/g, "");
const list = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

export function FilmForm({
  id,
  initial,
  canWrite,
  upcoming,
}: {
  id?: string;
  initial?: Film;
  canWrite: boolean;
  upcoming: number;
}) {
  const router = useRouter();
  const [f, setF] = useState<Film>(initial ?? EMPTY_FILM);
  const [slugTouched, setSlugTouched] = useState(!!id);
  const [lang, setLang] = useState<"en" | "hi" | "gu">("en");
  const [confirm, setConfirm] = useState(false);
  const { pending, run, fields } = useAction();
  const remove = useAction();
  const set = <K extends keyof Film>(k: K, v: Film[K]) => setF((p) => ({ ...p, [k]: v }));
  const trailerOk = /^https:\/\/\S+$/i.test(f.trailerUrl);

  return (
    <form
      className="mt-8 grid gap-10 pb-28 lg:grid-cols-[minmax(0,1fr)_320px] xl:gap-16"
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () =>
            saveFilm({
              ...f,
              id,
              cast: f.cast.filter((c) => c.name.trim()),
              crew: f.crew.filter((c) => c.name.trim()),
            }),
          {
            success: id ? "Film saved." : `${f.title} is on the programme.`,
            onOk: (d) => !id && d && router.replace(`/admin/films/${(d as { id: string }).id}`),
          },
        );
      }}
    >
      <fieldset
        disabled={!canWrite}
        className="[&:disabled_:is(input,textarea,select)]:bg-paper-2 [&:disabled_:is(input,textarea,select)]:text-ink-2 flex min-w-0 flex-col gap-12"
      >
        <Section n="01" title="Title">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" htmlFor="ff-title" error={fields.title} className="sm:col-span-2">
              <Input
                id="ff-title"
                value={f.title}
                required
                maxLength={120}
                className="font-display !text-[22px]"
                onChange={(e) =>
                  setF((p) => ({
                    ...p,
                    title: e.target.value,
                    slug: slugTouched ? p.slug : slugify(e.target.value),
                  }))
                }
              />
            </Field>
            <Field
              label="Slug"
              htmlFor="ff-slug"
              error={fields.slug}
              hint={`/en/movies/${f.slug || "…"}`}
            >
              <Input
                id="ff-slug"
                value={f.slug}
                required
                className="font-mono"
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", slugify(e.target.value));
                }}
              />
            </Field>
            <Field
              label="Aliases"
              htmlFor="ff-aliases"
              hint="Comma separated. Helps search and the assistant."
            >
              <Input
                id="ff-aliases"
                defaultValue={f.aliases.join(", ")}
                onChange={(e) => set("aliases", list(e.target.value))}
              />
            </Field>
            <Field label="Title in Hindi" htmlFor="ff-hi">
              <Input
                id="ff-hi"
                lang="hi"
                value={f.titleLocal.hi}
                onChange={(e) => set("titleLocal", { ...f.titleLocal, hi: e.target.value })}
              />
            </Field>
            <Field label="Title in Gujarati" htmlFor="ff-gu">
              <Input
                id="ff-gu"
                lang="gu"
                value={f.titleLocal.gu}
                onChange={(e) => set("titleLocal", { ...f.titleLocal, gu: e.target.value })}
              />
            </Field>
            <Field
              label="Tagline"
              htmlFor="ff-tagline"
              className="sm:col-span-2"
              error={fields.tagline}
            >
              <Input
                id="ff-tagline"
                value={f.tagline}
                maxLength={200}
                onChange={(e) => set("tagline", e.target.value)}
              />
            </Field>
          </div>
        </Section>

        <Section n="02" title="Story">
          <div className="flex flex-col gap-4">
            <div>
              <div
                role="tablist"
                aria-label="Synopsis language"
                className="border-rule flex border-b"
              >
                {(["en", "hi", "gu"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="tab"
                    aria-selected={lang === l}
                    onClick={() => setLang(l)}
                    className={cx(
                      "micro -mb-px min-h-10 border-b-2 px-3 transition-colors",
                      lang === l
                        ? "border-exit text-ink"
                        : "text-ink-3 hover:text-ink border-transparent",
                    )}
                  >
                    {{ en: "English", hi: "Hindi", gu: "Gujarati" }[l]}
                    {l !== "en" && !f.synopsis[l] && <span className="text-ink-3 ml-1">·</span>}
                  </button>
                ))}
              </div>
              <Textarea
                aria-label={`Synopsis (${lang})`}
                lang={lang}
                value={f.synopsis[lang]}
                required={lang === "en"}
                rows={5}
                className="mt-3"
                placeholder={
                  lang === "en"
                    ? "Two or three sentences. No spoilers."
                    : "Leave blank to fall back to English."
                }
                onChange={(e) => set("synopsis", { ...f.synopsis, [lang]: e.target.value })}
              />
              {fields["synopsis.en"] && (
                <p className="text-exit-ink mt-1 text-[12px]">{fields["synopsis.en"]}</p>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field
                label="Genres"
                htmlFor="ff-genres"
                hint="Comma separated"
                error={fields.genres}
                className="sm:col-span-2"
              >
                <Input
                  id="ff-genres"
                  defaultValue={f.genres.join(", ")}
                  onChange={(e) => set("genres", list(e.target.value))}
                />
              </Field>
              <Field label="Original language" htmlFor="ff-orig">
                <Select
                  id="ff-orig"
                  value={f.originalLanguage}
                  onChange={(e) => set("originalLanguage", e.target.value)}
                >
                  {LANGS.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Runtime (min)" htmlFor="ff-runtime" error={fields.runtimeMin}>
                <Input
                  id="ff-runtime"
                  type="number"
                  min={30}
                  max={300}
                  value={f.runtimeMin}
                  className="font-mono"
                  onChange={(e) => set("runtimeMin", Number(e.target.value))}
                />
              </Field>
              <Field label="Release date" htmlFor="ff-release" error={fields.releaseDate}>
                <Input
                  id="ff-release"
                  type="date"
                  required
                  value={f.releaseDate}
                  className="font-mono"
                  onChange={(e) => set("releaseDate", e.target.value)}
                />
              </Field>
              <div className="flex items-end pb-1">
                <Checkbox
                  label="Re-release (restored)"
                  checked={f.isReRelease}
                  onChange={(e) => set("isReRelease", e.target.checked)}
                />
              </div>
            </div>
            <Segmented
              label="Certificate"
              value={f.certificate}
              options={CERTS.map((c) => [c, c] as const)}
              onChange={(v) => set("certificate", v)}
              mono
            />
            <Segmented
              label="Status"
              value={f.status}
              options={STATUSES}
              onChange={(v) => set("status", v)}
            />
          </div>
        </Section>

        <Section n="03" title="Languages & formats" error={fields.languages ?? fields.formats}>
          <ul className="flex flex-col">
            {f.languages.map((l, i) => (
              <li
                key={i}
                className="border-rule grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto]"
              >
                <Select
                  aria-label="Language"
                  value={l.language}
                  onChange={(e) =>
                    set(
                      "languages",
                      f.languages.map((x, j) => (j === i ? { ...x, language: e.target.value } : x)),
                    )
                  }
                >
                  {LANGS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </Select>
                <Select
                  aria-label={`Subtitles for ${l.language}`}
                  className="col-span-3 row-start-2 sm:col-span-1 sm:row-start-auto"
                  value={l.subtitles ?? ""}
                  onChange={(e) =>
                    set(
                      "languages",
                      f.languages.map((x, j) =>
                        j === i ? { ...x, subtitles: e.target.value } : x,
                      ),
                    )
                  }
                >
                  <option value="">No subtitles</option>
                  {LANGS.map((x) => (
                    <option key={x} value={x}>
                      {x} subtitles
                    </option>
                  ))}
                </Select>
                <Checkbox
                  label="Dubbed"
                  checked={l.dubbed}
                  onChange={(e) =>
                    set(
                      "languages",
                      f.languages.map((x, j) => (j === i ? { ...x, dubbed: e.target.checked } : x)),
                    )
                  }
                />
                <RowBtn
                  label={`Remove ${l.language}`}
                  disabled={f.languages.length === 1}
                  onClick={() =>
                    set(
                      "languages",
                      f.languages.filter((_, j) => j !== i),
                    )
                  }
                >
                  ×
                </RowBtn>
              </li>
            ))}
          </ul>
          <Btn
            size="sm"
            variant="ghost"
            className="mt-2 self-start"
            onClick={() =>
              set("languages", [
                ...f.languages,
                {
                  language:
                    LANGS.find((x) => !f.languages.some((l) => l.language === x)) ?? "English",
                  dubbed: true,
                  subtitles: "",
                },
              ])
            }
          >
            + Add a language
          </Btn>
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Formats">
            {FORMATS.map((fmt) => {
              const on = f.formats.includes(fmt);
              return (
                <button
                  key={fmt}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    set("formats", on ? f.formats.filter((x) => x !== fmt) : [...f.formats, fmt])
                  }
                  className={cx(
                    "micro inline-flex min-h-10 items-center gap-2 rounded-xs border px-3 transition-[background-color,color,border-color,transform] active:scale-[0.97]",
                    on
                      ? "border-ink bg-ink text-paper"
                      : "border-rule-strong text-ink-2 hover:border-ink hover:text-ink",
                  )}
                >
                  <span
                    aria-hidden
                    className={cx("size-1.5 rounded-full", on ? "bg-exit" : "bg-rule-strong")}
                  />
                  {fmt}
                </button>
              );
            })}
          </div>
        </Section>

        <Section n="04" title="Cast & crew">
          <div className="grid gap-8">
            <People
              title="Cast"
              rows={f.cast.map((c) => ({ name: c.name, other: c.role }))}
              otherLabel="Role"
              onChange={(rows) =>
                set(
                  "cast",
                  rows.map((r) => ({ name: r.name, role: r.other })),
                )
              }
            />
            <People
              title="Crew"
              rows={f.crew.map((c) => ({ name: c.name, other: c.job }))}
              otherLabel="Job"
              onChange={(rows) =>
                set(
                  "crew",
                  rows.map((r) => ({ name: r.name, job: r.other })),
                )
              }
            />
          </div>
        </Section>

        <Section n="05" title="Media">
          <div className="grid gap-4">
            <Field
              label="Trailer URL"
              htmlFor="ff-trailer"
              error={fields.trailerUrl}
              hint={
                trailerOk ? undefined : "https:// only. Original trailers only, never a studio's."
              }
            >
              <div className="flex gap-2">
                <Input
                  id="ff-trailer"
                  type="url"
                  inputMode="url"
                  placeholder="https://"
                  value={f.trailerUrl}
                  onChange={(e) => set("trailerUrl", e.target.value)}
                />
                {trailerOk && (
                  <a
                    href={f.trailerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="micro border-rule-strong hover:border-ink inline-flex min-h-10 shrink-0 items-center gap-2 border px-3"
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
                      <path d="M2 1l7 4-7 4z" fill="currentColor" />
                    </svg>
                    Preview
                  </a>
                )}
              </div>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Poster override"
                htmlFor="ff-poster"
                error={fields.posterUrl}
                hint="Blank uses the generated poster."
              >
                <Input
                  id="ff-poster"
                  type="url"
                  placeholder="https://"
                  value={f.posterUrl}
                  onChange={(e) => set("posterUrl", e.target.value)}
                />
              </Field>
              <Field
                label="Backdrop override"
                htmlFor="ff-backdrop"
                error={fields.backdropUrl}
                hint="Blank uses the wide poster."
              >
                <Input
                  id="ff-backdrop"
                  type="url"
                  placeholder="https://"
                  value={f.backdropUrl}
                  onChange={(e) => set("backdropUrl", e.target.value)}
                />
              </Field>
            </div>
          </div>
        </Section>
      </fieldset>

      <aside className="order-first lg:order-none">
        <div className="flex gap-5 lg:sticky lg:top-8 lg:flex-col">
          <div className="w-36 shrink-0 sm:w-44 lg:w-full">
            <Poster
              film={{
                ...f,
                title: f.title || "Untitled",
                slug: f.slug || "preview",
                cast: f.cast.filter((c) => c.name),
                crew: f.crew.filter((c) => c.name),
              }}
              className="shadow-lift transition-[background-color] duration-300"
            />
            <p className="micro text-ink-3 mt-2">
              {f.posterUrl ? "Override set · preview shows generated" : "Live poster"}
            </p>
          </div>
          <fieldset disabled={!canWrite} className="flex min-w-0 flex-1 flex-col gap-4">
            <legend className="micro text-ink-2 mb-3">Palette</legend>
            <div className="grid grid-cols-3 gap-2">
              {(["ground", "ink", "accent"] as const).map((k) => (
                <label key={k} className="group flex cursor-pointer flex-col gap-1.5">
                  <span
                    className="border-rule-strong relative block h-12 border transition-transform group-hover:-translate-y-0.5"
                    style={{ background: f.palette[k] }}
                  >
                    <input
                      type="color"
                      value={f.palette[k]}
                      onChange={(e) =>
                        set("palette", { ...f.palette, [k]: e.target.value.toUpperCase() })
                      }
                      className="absolute inset-0 size-full cursor-pointer opacity-0"
                      aria-label={`${k} colour`}
                    />
                  </span>
                  <span className="micro text-ink-3">{k}</span>
                  <span className="text-ink-2 font-mono text-[11px]">{f.palette[k]}</span>
                </label>
              ))}
            </div>
            <Field label="Motif" htmlFor="ff-motif">
              <Select
                id="ff-motif"
                value={f.palette.motif}
                onChange={(e) =>
                  set("palette", {
                    ...f.palette,
                    motif: e.target.value as Film["palette"]["motif"],
                  })
                }
              >
                {MOTIFS.map((m) => (
                  <option key={m} value={m}>
                    {m[0].toUpperCase() + m.slice(1)}
                  </option>
                ))}
              </Select>
            </Field>
          </fieldset>
        </div>
      </aside>

      {canWrite && (
        <div className="border-rule bg-paper fixed inset-x-0 bottom-0 z-20 border-t lg:left-[248px]">
          <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-8 xl:px-12">
            <p className="micro text-ink-3 hidden sm:block">
              {id ? `${upcoming} upcoming shows` : "New film"}
            </p>
            <div className="ml-auto flex gap-2">
              {id && (
                <Btn variant="danger" onClick={() => setConfirm(true)}>
                  {upcoming > 0 || f.status === "archived" ? "Archive" : "Delete"}
                </Btn>
              )}
              <Btn type="submit" variant="primary" disabled={pending}>
                {pending ? "Saving…" : id ? "Save film" : "Add to programme"}
              </Btn>
            </div>
          </div>
        </div>
      )}

      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={`Remove ${f.title}?`}
        description="If it has ever had shows, it's archived so bookings keep their history. Otherwise it's deleted for good."
      >
        <div className="border-rule flex justify-end gap-2 border-t pt-4">
          <Btn variant="ghost" onClick={() => setConfirm(false)}>
            Keep it
          </Btn>
          <Btn
            variant="accent"
            disabled={remove.pending}
            onClick={() =>
              remove.run(() => removeFilm(id!), {
                onOk: (d) => {
                  setConfirm(false);
                  if (!(d as { archived: boolean })?.archived) router.replace("/admin/films");
                  else set("status", "archived");
                },
                success: "Done.",
              })
            }
          >
            {remove.pending ? "Working…" : "Remove"}
          </Btn>
        </div>
      </Dialog>
    </form>
  );
}

function Section({
  n,
  title,
  children,
  error,
}: {
  n: string;
  title: string;
  children: ReactNode;
  error?: string;
}) {
  return (
    <section className="flex flex-col">
      <header className="border-ink mb-5 flex items-baseline gap-4 border-b pb-2">
        <span className="text-exit-ink font-mono text-[12px] tabular-nums">FR {n}</span>
        <h2 className="font-display text-[28px] leading-none">{title}</h2>
        {error && (
          <p role="alert" className="text-exit-ink ml-auto text-[12px]">
            {error}
          </p>
        )}
      </header>
      {children}
    </section>
  );
}

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  mono,
}: {
  label: string;
  value: T;
  options: readonly (readonly [T, string])[];
  onChange: (v: T) => void;
  mono?: boolean;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-col gap-1.5">
      <span className="micro text-ink-2">{label}</span>
      <div className="flex flex-wrap">
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={cx(
              "-ml-px min-h-10 border px-3.5 text-[14px] transition-colors first:ml-0",
              mono && "font-mono text-[13px]",
              value === v
                ? "border-ink bg-ink text-paper relative z-10"
                : "border-rule-strong text-ink-2 hover:bg-paper-2 hover:text-ink",
            )}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function RowBtn({
  label,
  children,
  ...p
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="text-ink-3 hover:bg-paper-3 hover:text-ink grid size-9 place-items-center font-mono text-[14px] transition-colors disabled:opacity-30"
      {...p}
    >
      {children}
    </button>
  );
}

function People({
  title,
  rows,
  otherLabel,
  onChange,
}: {
  title: string;
  rows: { name: string; other: string }[];
  otherLabel: string;
  onChange: (r: { name: string; other: string }[]) => void;
}) {
  const move = (i: number, d: number) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    onChange(next);
  };
  return (
    <div className="flex flex-col">
      <p className="micro text-ink-2 mb-2">{title}</p>
      <ol className="flex flex-col">
        {rows.map((r, i) => (
          <li
            key={i}
            className="group border-rule grid grid-cols-[20px_minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2 border-b py-1.5"
          >
            <span className="text-ink-3 font-mono text-[11px] tabular-nums">
              {String(i + 1).padStart(2, "0")}
            </span>
            <input
              aria-label={`${title} ${i + 1} name`}
              placeholder="Name"
              value={r.name}
              className={cx(
                inputClass,
                "hover:border-rule-strong min-h-9 border-transparent bg-transparent px-1",
              )}
              onChange={(e) =>
                onChange(rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
              }
            />
            <input
              aria-label={`${title} ${i + 1} ${otherLabel.toLowerCase()}`}
              placeholder={otherLabel}
              value={r.other}
              className={cx(
                inputClass,
                "text-ink-2 hover:border-rule-strong min-h-9 border-transparent bg-transparent px-1",
              )}
              onChange={(e) =>
                onChange(rows.map((x, j) => (j === i ? { ...x, other: e.target.value } : x)))
              }
            />
            <span className="flex opacity-60 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
              <RowBtn label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                ↑
              </RowBtn>
              <RowBtn label="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                ↓
              </RowBtn>
              <RowBtn
                label={`Remove ${r.name || "row"}`}
                onClick={() => onChange(rows.filter((_, j) => j !== i))}
              >
                ×
              </RowBtn>
            </span>
          </li>
        ))}
      </ol>
      {!rows.length && (
        <p className="border-rule text-ink-3 border-b py-3 text-[13px]">No one listed yet.</p>
      )}
      <Btn
        size="sm"
        variant="ghost"
        className="mt-2 self-start"
        onClick={() => onChange([...rows, { name: "", other: "" }])}
      >
        + Add {title.toLowerCase()}
      </Btn>
    </div>
  );
}
