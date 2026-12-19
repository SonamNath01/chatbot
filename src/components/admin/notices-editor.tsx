"use client";
import { useState } from "react";
import { saveNotices } from "@/app/admin/(panel)/notices/actions";
import type { Notice } from "@/lib/admin/site-settings";
import { Badge, Btn, EmptyState, Field, Input, Panel } from "./ui";
import { useAction } from "./use-action";

const LANGS = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "gu", label: "ગુજરાતી" },
] as const;

export function NoticesEditor({
  value,
  canWrite,
  today,
}: {
  value: Notice[];
  canWrite: boolean;
  today: string;
}) {
  const [items, setItems] = useState(value);
  const { run, pending, fields } = useAction();
  const dirty = JSON.stringify(items) !== JSON.stringify(value);
  const patch = (id: string, p: Partial<Notice>) =>
    setItems(items.map((n) => (n.id === id ? { ...n, ...p } : n)));

  return (
    <div className="mt-8 flex flex-col gap-6">
      {items.length === 0 && (
        <EmptyState
          art="stub"
          title="No notices."
          body="Add one for a closure or special hours. It shows only between its dates."
        />
      )}
      {items.map((n, i) => {
        const state = today < n.from ? "Scheduled" : today > n.to ? "Over" : "Showing now";
        return (
          <Panel
            key={n.id}
            title={`Notice ${i + 1}`}
            meta={<Badge tone={state === "Showing now" ? "go" : "neutral"}>{state}</Badge>}
          >
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2 md:max-w-md">
                <Field label="From" error={fields[`${i}.from`]}>
                  <Input
                    type="date"
                    value={n.from}
                    disabled={!canWrite}
                    onChange={(e) => patch(n.id, { from: e.target.value })}
                  />
                </Field>
                <Field label="Until" error={fields[`${i}.to`]}>
                  <Input
                    type="date"
                    value={n.to}
                    min={n.from}
                    disabled={!canWrite}
                    onChange={(e) => patch(n.id, { to: e.target.value })}
                  />
                </Field>
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                {LANGS.map((l) => (
                  <Field
                    key={l.id}
                    label={l.label}
                    error={fields[`${i}.message.${l.id}`]}
                    hint={l.id === "en" ? undefined : "Empty shows English"}
                  >
                    <Input
                      lang={l.id}
                      value={n.message[l.id]}
                      maxLength={200}
                      disabled={!canWrite}
                      onChange={(e) =>
                        patch(n.id, { message: { ...n.message, [l.id]: e.target.value } })
                      }
                    />
                  </Field>
                ))}
              </div>
              <p className="bg-amber text-amber-ink rounded-xs px-4 py-2.5 text-[14px] font-[560]">
                {n.message.en || "Your notice appears like this across the top of the site."}
              </p>
              {canWrite && (
                <Btn
                  size="sm"
                  variant="ghost"
                  className="self-end"
                  onClick={() => setItems(items.filter((x) => x.id !== n.id))}
                >
                  Remove notice
                </Btn>
              )}
            </div>
          </Panel>
        );
      })}
      {canWrite && (
        <div className="flex items-center gap-2">
          <Btn
            size="sm"
            onClick={() =>
              setItems([
                ...items,
                {
                  id: Math.random().toString(36).slice(2, 10),
                  from: today,
                  to: today,
                  message: { en: "", hi: "", gu: "" },
                },
              ])
            }
          >
            Add a notice
          </Btn>
          {dirty && <span className="text-caution ml-auto text-[13px]">Unsaved changes</span>}
          <Btn
            variant="primary"
            className={dirty ? "" : "ml-auto"}
            disabled={!dirty || pending}
            onClick={() =>
              run(() => saveNotices(items), { success: "Notices saved. The site shows them now." })
            }
          >
            {pending ? "Saving…" : "Save notices"}
          </Btn>
        </div>
      )}
    </div>
  );
}
