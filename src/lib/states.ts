import { and, inArray, type SQL } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { db, Tx } from "@/db";

export type Machine = Readonly<Record<string, readonly string[]>>;

export const BOOKING = {
  pending: ["paid", "expired", "failed"],
  expired: ["paid", "failed"],
  paid: ["checked_in", "cancelled"],
  checked_in: ["cancelled"],
  cancelled: ["refunded"],
  failed: ["refunded"],
  refunded: [],
} as const satisfies Machine;

export const PAYMENT = {
  created: ["captured", "failed"],
  failed: ["captured", "failed"],
  captured: [],
} as const satisfies Machine;

export const REFUND = {
  requested: ["processing", "processed", "failed"],
  processing: ["processed", "failed"],
  failed: ["processing", "processed", "failed"],
  processed: [],
} as const satisfies Machine;

export const CHANGE_REFUND = {
  none: ["processing"],
  processing: ["processed", "failed"],
  failed: ["processing", "processed", "failed"],
  processed: [],
} as const satisfies Machine;

export const STRAY = {
  processing: ["processed", "failed"],
  failed: ["processing", "processed"],
  processed: [],
} as const satisfies Machine;

export const ORDER = {
  created: ["paid", "failed", "void"],
  failed: ["paid", "failed", "void"],
  void: ["paid"],
  paid: ["refunded"],
  refunded: [],
} as const satisfies Machine;

export const ACCOUNT_ORDER = {
  created: ["paid", "failed"],
  failed: ["paid", "failed"],
  paid: [],
} as const satisfies Machine;

export const SHOW = {
  scheduled: ["cancelled"],
  cancelled: [],
} as const satisfies Machine;

export const COMPLAINT = {
  open: ["acknowledged", "resolved"],
  acknowledged: ["resolved"],
  reopened: ["resolved"],
  resolved: ["closed", "reopened"],
  closed: [],
} as const satisfies Machine;

export const CONVERSATION = {
  bot: ["waiting_human", "human", "closed"],
  waiting_human: ["human", "bot", "closed"],
  human: ["bot", "closed"],
  closed: ["bot", "waiting_human"],
} as const satisfies Machine;

export const HANDOFF = {
  waiting: ["active", "callback", "returned", "closed"],
  callback: ["active", "closed"],
  active: ["returned", "closed"],
  returned: [],
  closed: [],
} as const satisfies Machine;

export const canMove = (m: Machine, from: string, to: string) => !!m[from]?.includes(to);
export const fromStates = (m: Machine, to: string) =>
  Object.keys(m).filter((s) => canMove(m, s, to));

/**
 * The one way to change a state column: `UPDATE … SET col = to WHERE <where> AND col IN (legal
 * from-states) RETURNING *`. An empty result means another writer got there first or the move is illegal.
 */
export async function move<T extends PgTable>(
  x: typeof db | Tx,
  table: T,
  m: Machine,
  where: SQL | undefined,
  to: string,
  set: { [K in keyof T["$inferInsert"]]?: T["$inferInsert"][K] | SQL } = {},
  key = "status",
): Promise<T["$inferSelect"][]> {
  const col = (table as unknown as Record<string, PgColumn>)[key];
  return (await x
    .update(table)
    .set({ ...set, [key]: to } as never)
    .where(and(where, inArray(col, fromStates(m, to))))
    .returning()) as T["$inferSelect"][];
}
