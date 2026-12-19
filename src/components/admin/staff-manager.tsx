"use client";
import { useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { createStaff, resetTwoStep, updateStaff } from "@/app/admin/(panel)/staff/actions";
import { ROLE_LABEL } from "@/lib/admin/nav";
import { whenShort } from "@/lib/admin/format";
import { Badge, Btn, Checkbox, Field, Input, Panel, Select, Table, cx, type Tone } from "./ui";
import { useAction } from "./use-action";

export interface StaffRow {
  userId: string;
  name: string;
  email: string;
  role: "super_admin" | "manager" | "box_office" | "analyst";
  cinemaId: string | null;
  cinemaCode: string | null;
  active: boolean;
  createdAt: string;
  lastSeen: string | null;
  twoStep: boolean;
  languages: string[];
}

const LANGS = [
  ["en", "English"],
  ["hi", "Hindi"],
  ["gu", "Gujarati"],
] as const;
type Cinema = { id: string; name: string; shortCode: string };

const ROLE_TONE: Record<StaffRow["role"], Tone> = {
  super_admin: "ink",
  manager: "neutral",
  box_office: "neutral",
  analyst: "neutral",
};
const ROLE_NOTE: Record<StaffRow["role"], string> = {
  super_admin: "Everything, across all four cinemas.",
  manager: "Shows, films, offers and bookings for one cinema.",
  box_office: "Inbox, bookings and check-in at one cinema.",
  analyst: "Reads every report. Changes nothing.",
};

export function StaffManager({
  rows,
  cinemas,
  selfId,
}: {
  rows: StaffRow[];
  cinemas: Cinema[];
  selfId: string;
}) {
  const [editing, setEditing] = useState<StaffRow | "new" | null>(null);
  const counts = rows.reduce<Record<string, number>>(
    (a, r) => ((a[r.role] = (a[r.role] ?? 0) + (r.active ? 1 : 0)), a),
    {},
  );
  return (
    <div className="mt-8 flex flex-col gap-8">
      <ol className="border-rule grid grid-cols-2 border-t border-l md:grid-cols-4">
        {(Object.keys(ROLE_NOTE) as StaffRow["role"][]).map((role) => (
          <li key={role} className="border-rule flex flex-col gap-2 border-r border-b p-4">
            <span className="micro text-ink-3">{ROLE_LABEL[role]}</span>
            <span className="font-mono text-[28px] leading-none tabular-nums">
              {String(counts[role] ?? 0).padStart(2, "0")}
            </span>
            <span className="text-ink-2 text-[13px]">{ROLE_NOTE[role]}</span>
          </li>
        ))}
      </ol>

      <Panel
        title="Roster"
        meta={`${rows.filter((r) => r.active).length} active`}
        actions={
          <Btn variant="primary" size="sm" onClick={() => setEditing("new")}>
            Add staff member
          </Btn>
        }
      >
        <Table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
              <th>Cinema</th>
              <th>Languages</th>
              <th>Two-step</th>
              <th>Last active</th>
              <th className="w-24">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.userId} className={cx(!r.active && "text-ink-3")}>
                <td>
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden
                      className={cx(
                        "grid size-8 shrink-0 place-items-center rounded-full border font-mono text-[11px]",
                        r.active ? "border-ink" : "border-rule-strong",
                      )}
                    >
                      {initials(r.name)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">
                        {r.name}
                        {r.userId === selfId && <span className="micro text-ink-3 ml-2">You</span>}
                      </p>
                      <p className="text-ink-3 truncate text-[13px]">{r.email}</p>
                    </div>
                  </div>
                </td>
                <td>
                  <Badge tone={r.active ? ROLE_TONE[r.role] : "neutral"}>
                    {ROLE_LABEL[r.role]}
                  </Badge>
                  {!r.active && <Badge className="ml-2">Locked</Badge>}
                </td>
                <td className="font-mono text-[13px]">{r.cinemaCode ?? "All"}</td>
                <td className="text-[13px] uppercase">{r.languages.join(" · ") || "—"}</td>
                <td>
                  <Badge tone={r.twoStep ? "go" : "neutral"}>{r.twoStep ? "On" : "Off"}</Badge>
                </td>
                <td className="text-ink-2 font-mono text-[13px] tabular-nums">
                  {r.lastSeen ? whenShort(r.lastSeen) : "Never"}
                </td>
                <td className="text-right">
                  <Btn
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditing(r)}
                    aria-label={`Edit ${r.name}`}
                  >
                    Edit
                  </Btn>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Panel>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Add staff member" : "Edit staff member"}
        description={
          editing === "new"
            ? "They sign in with this email and the temporary password. Ask them to keep it private."
            : undefined
        }
      >
        {editing && (
          <StaffForm
            key={editing === "new" ? "new" : editing.userId}
            row={editing === "new" ? null : editing}
            cinemas={cinemas}
            self={editing !== "new" && editing.userId === selfId}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </div>
  );
}

function StaffForm({
  row,
  cinemas,
  self,
  onDone,
}: {
  row: StaffRow | null;
  cinemas: Cinema[];
  self: boolean;
  onDone: () => void;
}) {
  const { pending, run, fields } = useAction();
  const [role, setRole] = useState<StaffRow["role"]>(row?.role ?? "box_office");
  const needsCinema = role === "manager" || role === "box_office";
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const base = {
          name: String(fd.get("name")),
          role,
          cinemaId: needsCinema ? String(fd.get("cinemaId") || "") || null : null,
          password: String(fd.get("password") ?? ""),
        };
        if (row)
          run(
            () =>
              updateStaff({
                ...base,
                userId: row.userId,
                active: fd.get("active") === "on",
                languages: fd.getAll("lang").map(String) as ("en" | "hi" | "gu")[],
              }),
            { success: "Saved.", onOk: onDone },
          );
        else
          run(() => createStaff({ ...base, email: String(fd.get("email")) }), {
            success: `${base.name} can sign in now.`,
            onOk: onDone,
          });
      }}
    >
      <Field label="Name" htmlFor="sf-name" error={fields.name}>
        <Input id="sf-name" name="name" defaultValue={row?.name} required autoComplete="off" />
      </Field>
      {!row && (
        <Field label="Work email" htmlFor="sf-email" error={fields.email}>
          <Input
            id="sf-email"
            name="email"
            type="email"
            required
            autoComplete="off"
            placeholder="name@interval.test"
          />
        </Field>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Role" htmlFor="sf-role" error={fields.role}>
          <Select
            id="sf-role"
            value={role}
            onChange={(e) => setRole(e.target.value as StaffRow["role"])}
            disabled={self}
          >
            {Object.entries(ROLE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Cinema"
          htmlFor="sf-cinema"
          error={fields.cinemaId}
          hint={needsCinema ? undefined : "Sees all cinemas."}
        >
          <Select
            id="sf-cinema"
            name="cinemaId"
            defaultValue={row?.cinemaId ?? ""}
            disabled={!needsCinema}
          >
            <option value="">{needsCinema ? "Choose a cinema" : "All cinemas"}</option>
            {cinemas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <Field
        label={row ? "New password (optional)" : "Temporary password"}
        htmlFor="sf-pass"
        error={fields.password}
        hint="At least 10 characters. Resetting signs them out everywhere."
      >
        <Input
          id="sf-pass"
          name="password"
          type="text"
          required={!row}
          minLength={10}
          autoComplete="new-password"
          defaultValue={row ? "" : suggestPassword()}
          className="font-mono"
        />
      </Field>
      {row && (
        <fieldset className="flex flex-col gap-2">
          <legend className="micro text-ink-2 mb-1.5">
            Chats in (hand-offs in these languages come to them first)
          </legend>
          <div className="flex flex-wrap gap-4">
            {LANGS.map(([v, l]) => (
              <Checkbox
                key={v}
                name="lang"
                value={v}
                label={l}
                defaultChecked={row.languages.includes(v)}
              />
            ))}
          </div>
        </fieldset>
      )}
      {row && (
        <Checkbox name="active" label="Can sign in" defaultChecked={row.active} disabled={self} />
      )}
      {row?.twoStep && (
        <div className="border-rule flex items-center justify-between gap-3 border-t pt-4 text-[14px]">
          <span className="text-ink-2">
            Lost their phone? Reset two-step and they set it up again at next sign-in.
          </span>
          <Btn
            size="sm"
            variant="danger"
            disabled={pending}
            onClick={() =>
              run(() => resetTwoStep(row.userId), { success: "Two-step reset.", onOk: onDone })
            }
          >
            Reset two-step
          </Btn>
        </div>
      )}
      <div className="border-rule mt-2 flex justify-end gap-2 border-t pt-4">
        <Btn variant="ghost" onClick={onDone}>
          Cancel
        </Btn>
        <Btn type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : row ? "Save changes" : "Add to roster"}
        </Btn>
      </div>
    </form>
  );
}

const initials = (n: string) =>
  n
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();

function suggestPassword() {
  const words = [
    "reel",
    "stub",
    "usher",
    "foyer",
    "matinee",
    "balcony",
    "encore",
    "lobby",
    "marquee",
    "premiere",
  ];
  const a = crypto.getRandomValues(new Uint32Array(3));
  return `${words[a[0] % words.length]}-${words[a[1] % words.length]}-${1000 + (a[2] % 9000)}`;
}
