"use client";
import { useState } from "react";
import { Badge, Btn, Checkbox, Field, Input, Panel, Select } from "@/components/admin/ui";
import { useAction } from "@/components/admin/use-action";
import type { Incident } from "@/components/site/extras";
import { saveIncident } from "../actions";

const LANGS = [
  { id: "en", label: "English" },
  { id: "hi", label: "हिन्दी" },
  { id: "gu", label: "ગુજરાતી" },
] as const;
const PARTS = [
  { id: "booking", label: "Booking" },
  { id: "payments", label: "Payments" },
  { id: "maxi", label: "Maxi (assistant)" },
] as const;

export function IncidentEditor({ value, canWrite }: { value: Incident; canWrite: boolean }) {
  const [v, setV] = useState(value);
  const { run, pending, fields } = useAction();
  const dirty = JSON.stringify(v) !== JSON.stringify(value);
  return (
    <Panel
      title="Status page notice"
      meta={<Badge tone={value.active ? "exit" : "go"}>{value.active ? "Showing" : "Off"}</Badge>}
      className="mt-8"
    >
      <div className="flex flex-col gap-5">
        <Checkbox
          label="Show an incident on the status page"
          checked={v.active}
          disabled={!canWrite}
          onChange={(e) => setV({ ...v, active: e.target.checked })}
        />
        <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
          <Field label="Level">
            <Select
              value={v.level}
              disabled={!canWrite}
              onChange={(e) => setV({ ...v, level: e.target.value as Incident["level"] })}
            >
              <option value="degraded">Slow or partly down</option>
              <option value="down">Down</option>
            </Select>
          </Field>
          <fieldset className="flex flex-wrap items-end gap-4">
            <legend className="text-ink-3 mb-2 text-[13px]">Affected</legend>
            {PARTS.map((p) => (
              <Checkbox
                key={p.id}
                label={p.label}
                checked={v.parts.includes(p.id)}
                disabled={!canWrite}
                onChange={(e) =>
                  setV({
                    ...v,
                    parts: e.target.checked
                      ? [...v.parts, p.id]
                      : v.parts.filter((x) => x !== p.id),
                  })
                }
              />
            ))}
          </fieldset>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {LANGS.map((l) => (
            <Field
              key={l.id}
              label={l.label}
              error={fields[`message.${l.id}`]}
              hint={l.id === "en" ? undefined : "Empty shows English"}
            >
              <Input
                lang={l.id}
                value={v.message[l.id]}
                maxLength={300}
                disabled={!canWrite}
                onChange={(e) => setV({ ...v, message: { ...v.message, [l.id]: e.target.value } })}
              />
            </Field>
          ))}
        </div>
        <p className="text-ink-3 text-[13px]">
          The status page also checks booking, payment and assistant failures over the last hour by
          itself. This notice overrides that for the parts you tick.
        </p>
        {canWrite && (
          <div className="flex items-center gap-2">
            {dirty && <span className="text-caution text-[13px]">Unsaved changes</span>}
            <Btn
              variant="primary"
              className="ml-auto"
              disabled={!dirty || pending}
              onClick={() =>
                run(
                  () =>
                    saveIncident({
                      active: v.active,
                      level: v.level,
                      parts: v.parts,
                      message: v.message,
                    }),
                  {
                    success: v.active ? "Notice is live on the status page." : "Notice removed.",
                  },
                )
              }
            >
              {pending ? "Saving…" : "Save"}
            </Btn>
          </div>
        )}
      </div>
    </Panel>
  );
}
