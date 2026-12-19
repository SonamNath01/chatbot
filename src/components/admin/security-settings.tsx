"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import {
  deleteContact,
  saveContact,
  saveFraudLimits,
  saveThresholds,
  sendTestAlert,
  setRequireTwoStep,
} from "@/app/admin/(panel)/security/actions";
import type { AlertThresholds } from "@/lib/admin/ops";
import type { FraudLimits } from "@/lib/settings";
import { Switch } from "./pricing-switch";
import { Badge, Btn, Checkbox, Field, Input, Panel, Table } from "./ui";
import { useAction } from "./use-action";

export interface ContactRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  anomalies: boolean;
  dailyReport: boolean;
  active: boolean;
}

export function TwoStepPolicy({ required, canWrite }: { required: boolean; canWrite: boolean }) {
  const { run, pending } = useAction();
  return (
    <Panel title="Two-step sign-in">
      <div className="flex items-center justify-between gap-6">
        <p className="text-ink-2 max-w-xl text-[14px]">
          {required
            ? "Required. Every staff member enters a code from their authenticator app after the password."
            : "Optional. Staff can turn it on for themselves from the account menu."}
        </p>
        <Switch
          checked={required}
          label="Require two-step sign-in for all staff"
          disabled={!canWrite || pending}
          onClick={() =>
            run(() => setRequireTwoStep(!required), {
              success: required
                ? "Two-step is optional now."
                : "Two-step is required for everyone.",
            })
          }
        />
      </div>
    </Panel>
  );
}

const LIMIT_FIELDS: { key: keyof FraudLimits["limits"]; label: string; hint: string }[] = [
  {
    key: "holdsPerHourPerSession",
    label: "Seat holds per hour, per browser",
    hint: "Stops one visitor locking up a show.",
  },
  {
    key: "holdsPerHourPerIp",
    label: "Seat holds per hour, per network",
    hint: "Higher, because offices and colleges share one.",
  },
  { key: "bookingsPerHourPerMobile", label: "Bookings per hour, per mobile", hint: "" },
  { key: "couponUsesPerMobilePer30Days", label: "Coupon uses per mobile, per 30 days", hint: "" },
];

export function FraudLimitsForm({ value, canWrite }: { value: FraudLimits; canWrite: boolean }) {
  const { run, pending, fields } = useAction();
  return (
    <Panel title="Fraud limits" meta="Read by the booking engine">
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const n = (k: string) => Number(fd.get(k));
          run(
            () =>
              saveFraudLimits({
                maxSeatsPerBooking: n("maxSeatsPerBooking"),
                limits: Object.fromEntries(
                  LIMIT_FIELDS.map((f) => [f.key, n(f.key)]),
                ) as FraudLimits["limits"],
              }),
            { success: "Limits saved." },
          );
        }}
      >
        <Field label="Seats per booking" htmlFor="fl-seats" error={fields.maxSeatsPerBooking}>
          <Input
            id="fl-seats"
            name="maxSeatsPerBooking"
            type="number"
            min={1}
            max={20}
            defaultValue={value.maxSeatsPerBooking}
            disabled={!canWrite}
            className="font-mono"
          />
        </Field>
        {LIMIT_FIELDS.map((f) => (
          <Field
            key={f.key}
            label={f.label}
            htmlFor={`fl-${f.key}`}
            hint={f.hint || undefined}
            error={fields[`limits.${f.key}`]}
          >
            <Input
              id={`fl-${f.key}`}
              name={f.key}
              type="number"
              min={1}
              defaultValue={value.limits[f.key]}
              disabled={!canWrite}
              className="font-mono"
            />
          </Field>
        ))}
        {canWrite && (
          <div className="flex items-end justify-end sm:col-span-2">
            <Btn type="submit" variant="primary" disabled={pending}>
              {pending ? "Saving…" : "Save limits"}
            </Btn>
          </div>
        )}
      </form>
    </Panel>
  );
}

const THRESHOLD_FIELDS: { key: keyof AlertThresholds; label: string }[] = [
  { key: "errorsPer5Min", label: "Server errors in 5 minutes" },
  { key: "paymentFailuresPer15Min", label: "Failed payments in 15 minutes" },
  { key: "complaintsPerHour", label: "Refund disputes in an hour" },
  { key: "cooldownMinutes", label: "Quiet time after an alert (minutes)" },
];

export function ThresholdsForm({ value, canWrite }: { value: AlertThresholds; canWrite: boolean }) {
  const { run, pending, fields } = useAction();
  return (
    <Panel title="Alert when" meta="Checked every 5 minutes">
      <form
        className="grid gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          run(
            () =>
              saveThresholds(
                Object.fromEntries(
                  THRESHOLD_FIELDS.map((f) => [f.key, Number(fd.get(f.key))]),
                ) as unknown as AlertThresholds,
              ),
            { success: "Alert levels saved." },
          );
        }}
      >
        {THRESHOLD_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} htmlFor={`th-${f.key}`} error={fields[f.key]}>
            <Input
              id={`th-${f.key}`}
              name={f.key}
              type="number"
              min={1}
              defaultValue={value[f.key]}
              disabled={!canWrite}
              className="font-mono"
            />
          </Field>
        ))}
        {canWrite && (
          <div className="flex justify-end sm:col-span-2">
            <Btn type="submit" variant="primary" disabled={pending}>
              {pending ? "Saving…" : "Save alert levels"}
            </Btn>
          </div>
        )}
      </form>
    </Panel>
  );
}

export function ContactsPanel({ rows, canWrite }: { rows: ContactRow[]; canWrite: boolean }) {
  const [editing, setEditing] = useState<ContactRow | "new" | null>(null);
  const { run, pending } = useAction();
  return (
    <Panel
      title="On-call and report contacts"
      meta="Stored encrypted"
      actions={
        canWrite && (
          <>
            <Btn
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => run(() => sendTestAlert(), { success: "Test alert sent." })}
            >
              Send test alert
            </Btn>
            <Btn size="sm" variant="primary" onClick={() => setEditing("new")}>
              Add contact
            </Btn>
          </>
        )
      }
    >
      {rows.length === 0 ? (
        <p className="text-ink-2 text-[14px]">
          Nobody gets alerts yet. Add the duty manager&apos;s mobile.
        </p>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Mobile</th>
              <th>Email</th>
              <th>Gets</th>
              <th className="w-20">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.active ? "" : "text-ink-3"}>
                <td className="font-medium">{r.name}</td>
                <td className="font-mono text-[13px]">{r.phone ?? "—"}</td>
                <td className="text-[13px]">{r.email ?? "—"}</td>
                <td className="flex flex-wrap gap-1.5">
                  {r.anomalies && <Badge>Alerts</Badge>}
                  {r.dailyReport && <Badge>Daily report</Badge>}
                  {!r.active && <Badge>Paused</Badge>}
                </td>
                <td className="text-right">
                  {canWrite && (
                    <Btn
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditing(r)}
                      aria-label={`Edit ${r.name}`}
                    >
                      Edit
                    </Btn>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Add a contact" : "Edit contact"}
        description="Alerts go to WhatsApp and email. Leave a field empty to skip that channel."
      >
        {editing && (
          <ContactForm row={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
        )}
      </Dialog>
    </Panel>
  );
}

function ContactForm({ row, onDone }: { row: ContactRow | null; onDone: () => void }) {
  const { run, pending, fields } = useAction();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        run(
          () =>
            saveContact({
              id: row?.id,
              name: String(fd.get("name")),
              phone: String(fd.get("phone") ?? ""),
              email: String(fd.get("email") ?? ""),
              anomalies: fd.get("anomalies") === "on",
              dailyReport: fd.get("dailyReport") === "on",
              active: fd.get("active") === "on",
            }),
          { success: "Contact saved.", onOk: onDone },
        );
      }}
    >
      <Field label="Name" htmlFor="ac-name" error={fields.name}>
        <Input id="ac-name" name="name" defaultValue={row?.name} required autoComplete="off" />
      </Field>
      <Field
        label="Mobile"
        htmlFor="ac-phone"
        error={fields.phone}
        hint={row?.phone ? `Saved: ${row.phone}. Leave empty to keep it.` : undefined}
      >
        <Input
          id="ac-phone"
          name="phone"
          inputMode="tel"
          autoComplete="off"
          placeholder="98765 43210"
        />
      </Field>
      <Field
        label="Email"
        htmlFor="ac-email"
        error={fields.email}
        hint={row?.email ? `Saved: ${row.email}. Leave empty to keep it.` : undefined}
      >
        <Input id="ac-email" name="email" type="email" autoComplete="off" />
      </Field>
      <div className="flex flex-wrap gap-4">
        <Checkbox name="anomalies" label="On-call alerts" defaultChecked={row?.anomalies ?? true} />
        <Checkbox
          name="dailyReport"
          label="Daily report"
          defaultChecked={row?.dailyReport ?? true}
        />
        <Checkbox name="active" label="Active" defaultChecked={row?.active ?? true} />
      </div>
      <div className="border-rule mt-2 flex justify-between gap-2 border-t pt-4">
        {row ? (
          <Btn
            variant="danger"
            disabled={pending}
            onClick={() => run(() => deleteContact(row.id), { success: "Removed.", onOk: onDone })}
          >
            Remove
          </Btn>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={onDone}>
            Cancel
          </Btn>
          <Btn type="submit" variant="primary" disabled={pending}>
            {pending ? "Saving…" : "Save"}
          </Btn>
        </div>
      </div>
    </form>
  );
}
