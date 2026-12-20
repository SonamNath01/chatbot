"use client";
import { useActionState } from "react";
import { Btn, Input, Select } from "@/components/admin/ui";
import type { ActionResult } from "@/lib/admin/guard";
import { updateCinemaAlert, updateLostItem } from "./actions";

export function AlertActions({ id, status }: { id: string; status: string }) {
  const [res, action, pending] = useActionState<ActionResult<void> | null, FormData>(
    updateCinemaAlert,
    null,
  );
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      {status === "open" && (
        <Btn type="submit" size="sm" name="status" value="acknowledged" disabled={pending}>
          On my way
        </Btn>
      )}
      <Btn
        type="submit"
        size="sm"
        variant="primary"
        name="status"
        value="resolved"
        disabled={pending}
      >
        Resolved
      </Btn>
      {res && !res.ok && (
        <span role="alert" className="text-exit-ink text-[13px]">
          {res.error}
        </span>
      )}
    </form>
  );
}

const STATES = ["reported", "searching", "found", "returned", "closed"] as const;

export function LostActions({ id, status }: { id: string; status: string }) {
  const [res, action, pending] = useActionState<ActionResult<void> | null, FormData>(
    updateLostItem,
    null,
  );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Select name="status" defaultValue={status} aria-label="Case status" className="w-36">
        {STATES.map((s) => (
          <option key={s} value={s}>
            {s[0].toUpperCase() + s.slice(1)}
          </option>
        ))}
      </Select>
      <Input
        name="note"
        placeholder="Note (optional)"
        maxLength={200}
        aria-label="Note"
        className="w-48"
      />
      <Btn type="submit" size="sm" disabled={pending}>
        Update
      </Btn>
      {res && !res.ok && (
        <span role="alert" className="text-exit-ink text-[13px]">
          {res.error}
        </span>
      )}
    </form>
  );
}
