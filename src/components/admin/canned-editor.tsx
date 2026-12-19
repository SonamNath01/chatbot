"use client";
import { useState } from "react";
import { saveCanned } from "@/app/admin/(panel)/canned/actions";
import type { CannedReplies } from "@/lib/admin/canned";
import { ReorderList } from "./reorder";
import { Badge, Btn, Input, Textarea, cx } from "./ui";
import { useAction } from "./use-action";

const LANGS = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "gu", label: "ગુજરાતી" },
] as const;
type Lang = (typeof LANGS)[number]["id"];
type Row = { key: string; label: string; text: string };

const withKeys = (v: CannedReplies) =>
  Object.fromEntries(
    LANGS.map((l) => [
      l.id,
      (v[l.id] ?? []).map((r, i) => ({ ...r, key: `${l.id}-${i}-${r.label}` })),
    ]),
  ) as Record<Lang, Row[]>;

export function CannedEditor({
  value,
  canWrite,
  agent,
}: {
  value: CannedReplies;
  canWrite: boolean;
  agent: string;
}) {
  const [lang, setLang] = useState<Lang>("en");
  const [rows, setRows] = useState(() => withKeys(value));
  const [saved, setSaved] = useState(() => JSON.stringify(withKeys(value)));
  const { run, pending, fields } = useAction();
  const dirty = JSON.stringify(rows) !== saved;
  const list = rows[lang];
  const set = (next: Row[]) => setRows((r) => ({ ...r, [lang]: next }));
  const patch = (key: string, p: Partial<Row>) =>
    set(list.map((r) => (r.key === key ? { ...r, ...p } : r)));

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-label="Replies">
        <div role="tablist" aria-label="Language" className="border-rule mb-2 flex gap-5 border-b">
          {LANGS.map((l) => (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={lang === l.id}
              onClick={() => setLang(l.id)}
              className={cx(
                "-mb-px flex items-center gap-2 border-b-2 pb-2.5 text-[15px] transition-colors",
                lang === l.id
                  ? "border-exit text-ink"
                  : "text-ink-3 hover:text-ink border-transparent",
              )}
            >
              {l.label}
              <span className="text-ink-3 font-mono text-[12px] tabular-nums">
                {rows[l.id].length}
              </span>
            </button>
          ))}
        </div>
        {list.length === 0 ? (
          <p className="text-ink-2 py-8 text-[14px]">
            No replies in this language yet. Agents will see none for these chats.
          </p>
        ) : (
          <ReorderList
            items={list}
            keyOf={(r) => r.key}
            labelOf={(r) => r.label}
            onReorder={set}
            disabled={!canWrite}
          >
            {(r, i) => (
              <div
                lang={lang}
                className="grid gap-2 py-4 pr-1 sm:grid-cols-[160px_minmax(0,1fr)_auto] sm:items-start"
              >
                <Input
                  aria-label={`Label ${i + 1}`}
                  value={r.label}
                  maxLength={24}
                  disabled={!canWrite}
                  onChange={(e) => patch(r.key, { label: e.target.value })}
                  aria-invalid={!!fields[`${lang}.${i}.label`]}
                />
                <Textarea
                  aria-label={`Reply ${i + 1}`}
                  value={r.text}
                  maxLength={600}
                  disabled={!canWrite}
                  onChange={(e) => patch(r.key, { text: e.target.value })}
                  aria-invalid={!!fields[`${lang}.${i}.text`]}
                  className="min-h-20"
                />
                {canWrite && (
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() => set(list.filter((x) => x.key !== r.key))}
                    aria-label={`Remove ${r.label}`}
                    className="justify-self-end"
                  >
                    Remove
                  </Btn>
                )}
              </div>
            )}
          </ReorderList>
        )}
        {canWrite && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Btn
              size="sm"
              onClick={() => set([...list, { key: `${lang}-${Date.now()}`, label: "", text: "" }])}
            >
              Add a reply
            </Btn>
            {dirty && <span className="text-caution ml-auto text-[13px]">Unsaved changes</span>}
            <Btn
              variant="primary"
              disabled={!dirty || pending}
              className={cx(!dirty && "ml-auto")}
              onClick={() =>
                run(
                  () =>
                    saveCanned(
                      Object.fromEntries(
                        LANGS.map((l) => [
                          l.id,
                          rows[l.id].map(({ label, text }) => ({ label, text })),
                        ]),
                      ) as CannedReplies,
                    ),
                  { success: "Canned replies saved.", onOk: () => setSaved(JSON.stringify(rows)) },
                )
              }
            >
              {pending ? "Saving…" : "Save all languages"}
            </Btn>
          </div>
        )}
      </section>
      <aside
        aria-label="How agents see them"
        className="flex flex-col gap-3 lg:sticky lg:top-6 lg:self-start"
      >
        <p className="micro text-ink-2">In the inbox</p>
        <div className="bg-paper-2 rounded-card flex flex-col gap-3 p-4">
          <div className="flex flex-wrap gap-2">
            {list.map((r) => (
              <Badge key={r.key}>{r.label || "Untitled"}</Badge>
            ))}
          </div>
          {list[0] && (
            <p
              lang={lang}
              className="bg-ink text-paper self-end rounded-[14px] px-3.5 py-2.5 text-[14px] leading-relaxed"
            >
              {list[0].text.replace("{name}", agent) || "…"}
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
