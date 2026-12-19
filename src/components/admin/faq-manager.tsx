"use client";
import { useMemo, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { deleteFaq, reorderFaqs, saveFaq, setFaqActive } from "@/app/admin/(panel)/bot/actions";
import { ReorderList, TriPreview } from "./reorder";
import { Switch } from "./pricing-switch";
import { Btn, EmptyState, Field, Input, Textarea, cx } from "./ui";
import { useAction } from "./use-action";

type L = { en: string; hi: string; gu: string };
export interface FaqRow {
  id: string;
  topic: string;
  question: L;
  answer: L;
  keywords: string[];
  sort: number;
  active: boolean;
  updatedAt: string;
}

const LANGS = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "gu", label: "ગુજરાતી" },
] as const;

export function FaqManager({ faqs: saved, canWrite }: { faqs: FaqRow[]; canWrite: boolean }) {
  const [faqs, setFaqs] = useState(saved);
  const [prev, setPrev] = useState(saved);
  if (prev !== saved) {
    setPrev(saved);
    setFaqs(saved);
  }
  const reorder = useAction();
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [editing, setEditing] = useState<FaqRow | "new" | null>(null);
  const { run, pending } = useAction();
  const topics = useMemo(() => [...new Set(faqs.map((f) => f.topic))].sort(), [faqs]);
  const needle = q.trim().toLowerCase();
  const shown = faqs.filter(
    (f) =>
      (!topic || f.topic === topic) &&
      (!needle ||
        [f.topic, ...Object.values(f.question), ...Object.values(f.answer), ...f.keywords].some(
          (t) => t.toLowerCase().includes(needle),
        )),
  );
  const missing = (f: FaqRow) =>
    LANGS.filter((l) => !f.question[l.id] || !f.answer[l.id]).map((l) => l.id.toUpperCase());

  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-8">
      <div className="border-rule flex flex-wrap items-end justify-between gap-4 border-b pb-4">
        <div>
          <h2 id="faq-title" className="font-display text-[32px] leading-none">
            Knowledge base
          </h2>
          <p className="text-ink-2 mt-2 max-w-xl text-[14px]">
            The assistant quotes these answers word for word when a guest asks. Changes are live on
            the next message.
          </p>
        </div>
        {canWrite && (
          <Btn variant="primary" size="sm" onClick={() => setEditing("new")}>
            New answer
          </Btn>
        )}
      </div>

      <div className="flex flex-col gap-3 py-4 md:flex-row md:items-center">
        <Input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search questions, answers, keywords"
          aria-label="Search the knowledge base"
          className="md:max-w-xs"
        />
        <div className="flex flex-wrap gap-1" role="group" aria-label="Filter by topic">
          {[null, ...topics].map((t) => (
            <button
              key={t ?? "all"}
              type="button"
              aria-pressed={topic === t}
              onClick={() => setTopic(t)}
              className={cx(
                "min-h-8 rounded-xs border px-2.5 text-[12.5px] font-medium transition-[background-color,border-color] duration-150",
                topic === t
                  ? "border-ink bg-ink text-paper"
                  : "border-rule-strong text-ink-2 hover:border-ink",
              )}
            >
              {t?.replace(/_/g, " ") ?? `All ${faqs.length}`}
            </button>
          ))}
        </div>
      </div>

      {canWrite && !needle && !topic && faqs.length > 1 && (
        <p className="text-ink-3 pb-3 text-[13px]">
          Drag the handle, or focus it and use the arrow keys, to set the order guests see answers
          in.
        </p>
      )}
      {shown.length ? (
        <div className="border-rule border-t">
          <ReorderList
            items={shown}
            keyOf={(f) => f.id}
            labelOf={(f) => f.question.en}
            disabled={!canWrite || !!needle || !!topic || reorder.pending}
            onReorder={(next) => {
              setFaqs(next);
              reorder.run(() => reorderFaqs(next.map((f) => f.id)), { success: "Order saved." });
            }}
          >
            {(f, i) => (
              <div
                className={cx(
                  "grid gap-x-6 gap-y-2 py-5 pr-1 md:grid-cols-[48px_minmax(0,1fr)_auto]",
                  !f.active && "text-ink-3",
                )}
              >
                <span className="text-ink-3 font-mono text-[12px] tabular-nums">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div className="min-w-0">
                  <p className="micro text-ink-3">{f.topic.replace(/_/g, " ")}</p>
                  <p className="font-display mt-1 text-[22px] leading-tight">{f.question.en}</p>
                  <p className="text-ink-2 mt-2 line-clamp-2 max-w-3xl text-[14px]">
                    {f.answer.en}
                  </p>
                  <p className="mt-2 flex flex-wrap gap-1">
                    {f.keywords.slice(0, 8).map((k) => (
                      <span
                        key={k}
                        className="border-rule text-ink-2 rounded-xs border px-1.5 py-0.5 font-mono text-[11px]"
                      >
                        {k}
                      </span>
                    ))}
                    {missing(f).length > 0 && (
                      <span className="border-caution/40 text-caution rounded-xs border px-1.5 py-0.5 text-[12.5px] font-medium">
                        missing {missing(f).join(" ")}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-3 md:self-start">
                  <Switch
                    checked={f.active}
                    label={`${f.question.en}: ${f.active ? "live" : "hidden"}`}
                    disabled={!canWrite || pending}
                    onClick={() =>
                      run(() => setFaqActive(f.id, !f.active), {
                        success: f.active ? "Hidden from the assistant." : "Live again.",
                      })
                    }
                  />
                  {canWrite && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditing(f)}
                      aria-label={`Edit: ${f.question.en}`}
                    >
                      Edit
                    </Btn>
                  )}
                </div>
              </div>
            )}
          </ReorderList>
        </div>
      ) : (
        <EmptyState
          title={faqs.length ? "Nothing matches." : "No answers yet."}
          body={
            faqs.length
              ? "Try another word, or clear the topic filter."
              : "Add the questions guests ask most: parking, refunds, food, accessibility."
          }
        />
      )}

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "New answer" : "Edit answer"}
        className="max-h-[92dvh] max-w-2xl! overflow-y-auto"
      >
        {editing && (
          <FaqForm
            key={editing === "new" ? "new" : editing.id}
            faq={editing === "new" ? null : editing}
            topics={topics}
            nextSort={faqs.length}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </section>
  );
}

function FaqForm({
  faq,
  topics,
  nextSort,
  onDone,
}: {
  faq: FaqRow | null;
  topics: string[];
  nextSort: number;
  onDone: () => void;
}) {
  const { run, pending, fields } = useAction();
  const del = useAction();
  const [lang, setLang] = useState<"en" | "hi" | "gu">("en");
  const [preview, setPreview] = useState<Parameters<typeof saveFaq>[0] | null>(null);
  return (
    <form
      className="flex flex-col gap-4"
      onInvalidCapture={(e) => {
        const l = (e.target as HTMLElement).closest("[lang]")?.getAttribute("lang");
        if (l === "en" || l === "hi" || l === "gu") setLang(l);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const s = (k: string) => String(fd.get(k) ?? "").trim();
        const l10n = (k: string) => ({ en: s(`${k}.en`), hi: s(`${k}.hi`), gu: s(`${k}.gu`) });
        setPreview({
          id: faq?.id,
          topic: s("topic"),
          question: l10n("question"),
          answer: l10n("answer"),
          keywords: s("keywords")
            .split(",")
            .map((k) => k.trim())
            .filter(Boolean),
          sort: Number(s("sort") || 0),
          active: fd.get("active") === "on",
        });
      }}
    >
      {preview && (
        <div className="flex flex-col gap-3">
          <p className="text-ink-2 text-[14px]">
            This is how guests see it in each language. Check it, then save.
          </p>
          <TriPreview title={preview.question as L} body={preview.answer as L} />
        </div>
      )}
      <div hidden={!!preview} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <Field label="Topic" htmlFor="fq-topic" error={fields.topic}>
            <Input
              id="fq-topic"
              name="topic"
              list="fq-topics"
              defaultValue={faq?.topic}
              required
              placeholder="parking"
              className="font-mono"
              autoComplete="off"
            />
          </Field>
          <Field label="Order" htmlFor="fq-sort">
            <Input
              id="fq-sort"
              name="sort"
              type="number"
              min={0}
              max={999}
              defaultValue={faq?.sort ?? nextSort}
              className="font-mono"
            />
          </Field>
          <datalist id="fq-topics">
            {topics.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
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
            </button>
          ))}
        </div>
        {LANGS.map((l) => (
          <div key={l.id} hidden={lang !== l.id} lang={l.id} className="flex flex-col gap-4">
            <Field label="Question" htmlFor={`fq-q-${l.id}`} error={fields[`question.${l.id}`]}>
              <Input
                id={`fq-q-${l.id}`}
                name={`question.${l.id}`}
                defaultValue={faq?.question[l.id]}
                required={l.id === "en"}
              />
            </Field>
            <Field
              label="Answer"
              htmlFor={`fq-a-${l.id}`}
              error={fields[`answer.${l.id}`]}
              hint={
                l.id === "en"
                  ? undefined
                  : "Write it the way a local would say it, not a translation."
              }
            >
              <Textarea
                id={`fq-a-${l.id}`}
                name={`answer.${l.id}`}
                defaultValue={faq?.answer[l.id]}
                required={l.id === "en"}
                className="min-h-40"
              />
            </Field>
          </div>
        ))}
        <Field
          label="Keywords"
          htmlFor="fq-kw"
          hint="Comma separated. Include Hinglish and Gujlish spellings guests type."
        >
          <Input
            id="fq-kw"
            name="keywords"
            defaultValue={faq?.keywords.join(", ")}
            placeholder="parking, gaadi, પાર્કિંગ"
          />
        </Field>
        <label className="inline-flex min-h-8 cursor-pointer items-center gap-2 text-[14px]">
          <input
            type="checkbox"
            name="active"
            defaultChecked={faq?.active ?? true}
            className="accent-ink size-4"
          />
          Live for the assistant
        </label>
      </div>
      <div className="border-rule mt-2 flex items-center justify-between gap-2 border-t pt-4">
        {faq ? (
          <Btn
            variant="danger"
            size="sm"
            disabled={del.pending}
            onClick={() =>
              confirm("Delete this answer? The assistant stops using it at once.") &&
              del.run(() => deleteFaq(faq.id), { success: "Answer deleted.", onOk: onDone })
            }
          >
            Delete
          </Btn>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={() => (preview ? setPreview(null) : onDone())}>
            {preview ? "Keep editing" : "Cancel"}
          </Btn>
          {preview ? (
            <Btn
              variant="primary"
              disabled={pending}
              onClick={() =>
                run(() => saveFaq(preview), {
                  success: "Answer saved. The assistant uses it now.",
                  onOk: onDone,
                })
              }
            >
              {pending ? "Saving…" : "Save answer"}
            </Btn>
          ) : (
            <Btn type="submit" variant="primary">
              Preview
            </Btn>
          )}
        </div>
      </div>
    </form>
  );
}
