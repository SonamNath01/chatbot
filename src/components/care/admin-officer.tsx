"use client";
import { useState } from "react";
import { saveCareSettings } from "@/app/admin/(panel)/complaints/actions";
import { Btn, Field, Input, Panel, Textarea } from "@/components/admin/ui";
import { useAction } from "@/components/admin/use-action";
import type { CareContacts, GrievanceOfficer } from "@/lib/care/settings";

const PEOPLE = [
  ["regionalHead", "Regional head", "Second escalation level"],
  ["seniorManagement", "Senior management", "Safety reports"],
  ["privacyOfficer", "Privacy officer", "Privacy complaints and rights requests"],
] as const;

export function OfficerEditor({
  officer,
  contacts,
  canWrite,
}: {
  officer: GrievanceOfficer;
  contacts: CareContacts;
  canWrite: boolean;
}) {
  const [o, setO] = useState(officer);
  const [c, setC] = useState(contacts);
  const { run, pending, fields } = useAction();
  const dirty = JSON.stringify({ o, c }) !== JSON.stringify({ o: officer, c: contacts });
  const of = (k: keyof GrievanceOfficer) => ({
    value: o[k],
    disabled: !canWrite,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setO({ ...o, [k]: e.target.value }),
  });

  return (
    <form
      className="mt-8 flex flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveCareSettings({ officer: o, contacts: c }), {
          success: "Saved. The site shows the new details now.",
        });
      }}
    >
      <Panel title="Grievance officer" meta="Public">
        <div className="grid gap-4 md:grid-cols-2">
          <Field htmlFor="of-name" label="Name" error={fields["officer.name"]}>
            <Input id="of-name" {...of("name")} maxLength={200} />
          </Field>
          <Field htmlFor="of-designation" label="Designation" error={fields["officer.designation"]}>
            <Input id="of-designation" {...of("designation")} maxLength={200} />
          </Field>
          <Field htmlFor="of-email" label="Email" error={fields["officer.email"]}>
            <Input id="of-email" type="email" {...of("email")} maxLength={200} />
          </Field>
          <Field htmlFor="of-phone" label="Phone" error={fields["officer.phone"]}>
            <Input id="of-phone" type="tel" {...of("phone")} maxLength={200} />
          </Field>
          <Field htmlFor="of-hours" label="Hours" error={fields["officer.hours"]}>
            <Input id="of-hours" {...of("hours")} maxLength={200} />
          </Field>
          <Field
            htmlFor="of-address"
            label="Postal address"
            error={fields["officer.address"]}
            className="md:col-span-2"
          >
            <Textarea id="of-address" rows={2} {...of("address")} maxLength={400} />
          </Field>
        </div>
      </Panel>

      <Panel title="Routing contacts" meta="Staff only">
        <div className="flex flex-col gap-5">
          {PEOPLE.map(([k, label, hint]) => (
            <fieldset key={k} className="grid gap-3 md:grid-cols-3">
              <legend className="mb-2 text-[14px] font-medium">
                {label} <span className="text-ink-3 font-normal">· {hint}</span>
              </legend>
              {(["name", "email", "phone"] as const).map((f) => (
                <Field
                  htmlFor={`c-${k}-${f}`}
                  key={f}
                  label={f[0].toUpperCase() + f.slice(1)}
                  error={fields[`contacts.${k}.${f}`]}
                >
                  <Input
                    id={`c-${k}-${f}`}
                    value={c[k][f]}
                    disabled={!canWrite}
                    maxLength={200}
                    onChange={(e) => setC({ ...c, [k]: { ...c[k], [f]: e.target.value } })}
                  />
                </Field>
              ))}
            </fieldset>
          ))}
          <div className="grid gap-3 md:grid-cols-2">
            <Field
              htmlFor="c-finance"
              label="Finance team email"
              hint="Payment and refund complaints"
              error={fields["contacts.finance"]}
            >
              <Input
                id="c-finance"
                type="email"
                value={c.finance}
                disabled={!canWrite}
                onChange={(e) => setC({ ...c, finance: e.target.value })}
              />
            </Field>
            <Field
              htmlFor="c-food"
              label="Food team email"
              hint="Food and drink complaints"
              error={fields["contacts.foodTeam"]}
            >
              <Input
                id="c-food"
                type="email"
                value={c.foodTeam}
                disabled={!canWrite}
                onChange={(e) => setC({ ...c, foodTeam: e.target.value })}
              />
            </Field>
          </div>
        </div>
      </Panel>

      {canWrite ? (
        <div className="flex gap-2">
          <Btn type="submit" variant="primary" disabled={pending || !dirty}>
            Save
          </Btn>
          {dirty && (
            <Btn variant="ghost" disabled={pending} onClick={() => (setO(officer), setC(contacts))}>
              Discard changes
            </Btn>
          )}
        </div>
      ) : (
        <p className="text-ink-3 text-[14px]">Only a super admin can change these.</p>
      )}
    </form>
  );
}
