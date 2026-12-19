import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { db, schema } from "@/db";
import { AuditDiff } from "@/components/admin/audit-diff";
import {
  BtnLink,
  Denied,
  EmptyState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  btnClass,
  cx,
} from "@/components/admin/ui";
import { whenShort } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { ROLE_LABEL } from "@/lib/admin/nav";
import { addDaysKey, fromIST } from "@/lib/time";

export const metadata: Metadata = { title: "Audit log" };

const PAGE = 50;
const short = (id: string) => (/^[0-9a-f-]{36}$/i.test(id) ? id.slice(0, 8) : id);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
  .catch(undefined);
const Filter = z.object({
  entity: z.string().max(40).optional().catch(undefined),
  action: z.string().max(60).optional().catch(undefined),
  actor: z.string().max(80).optional().catch(undefined),
  from: day,
  to: day,
  page: z.coerce.number().int().min(1).max(5000).default(1).catch(1),
});

const ENTITY_HREF: Record<string, (id: string) => string> = {
  booking: (id) => `/admin/bookings/${id}`,
  conversation: (id) => `/admin/inbox?c=${id}`,
};

export default function AuditPage(props: PageProps<"/admin/audit">) {
  return (
    <>
      <PageHeader
        eyebrow="Team"
        title="Audit log"
        description="Every change anyone made in the back of house: who, when, and exactly what it was before and after."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[480px]" />}>
        <Log searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}

async function Log({ searchParams }: { searchParams: PageProps<"/admin/audit">["searchParams"] }) {
  const { allowed } = await pageStaffWith("audit.read");
  if (!allowed) return <Denied what="the audit log" />;
  const raw = await searchParams;
  const f = Filter.parse(
    Object.fromEntries(
      Object.entries(raw).map(([k, v]) => [k, (Array.isArray(v) ? v[0] : v) || undefined]),
    ),
  );
  const a = schema.auditLog;
  const where = and(
    f.entity ? eq(a.entity, f.entity) : undefined,
    f.action ? eq(a.action, f.action) : undefined,
    f.actor ? eq(a.actorId, f.actor) : undefined,
    f.from ? gte(a.createdAt, fromIST(f.from)) : undefined,
    f.to ? lt(a.createdAt, fromIST(addDaysKey(f.to, 1))) : undefined,
  );
  const [rows, [{ n }], facets, actors] = await Promise.all([
    db
      .select({ a, name: schema.staff.displayName })
      .from(a)
      .leftJoin(schema.staff, eq(schema.staff.userId, a.actorId))
      .where(where)
      .orderBy(desc(a.createdAt))
      .limit(PAGE)
      .offset((f.page - 1) * PAGE),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(a)
      .where(where),
    db.selectDistinct({ entity: a.entity, action: a.action }).from(a).orderBy(a.entity, a.action),
    db
      .select({ id: schema.staff.userId, name: schema.staff.displayName })
      .from(schema.staff)
      .orderBy(schema.staff.displayName),
  ]);
  const entities = [...new Set(facets.map((x) => x.entity))];
  const actions = facets.filter((x) => !f.entity || x.entity === f.entity).map((x) => x.action);
  const pages = Math.max(1, Math.ceil(n / PAGE));
  const qs = (page: number) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, page }))
      if (v && !(k === "page" && v === 1)) p.set(k, String(v));
    return `/admin/audit?${p}`;
  };
  const filtered = !!(f.entity || f.action || f.actor || f.from || f.to);

  return (
    <div className="mt-8 flex flex-col gap-6">
      <Form
        action="/admin/audit"
        className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end"
      >
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Entity</span>
          <Select name="entity" defaultValue={f.entity ?? ""}>
            <option value="">Everything</option>
            {entities.map((e) => (
              <option key={e} value={e}>
                {e.replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Action</span>
          <Select name="action" defaultValue={f.action ?? ""}>
            <option value="">Any action</option>
            {actions.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">Who</span>
          <Select name="actor" defaultValue={f.actor ?? ""}>
            <option value="">Anyone</option>
            {actors.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">From</span>
          <Input type="date" name="from" defaultValue={f.from} className="font-mono" />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="micro text-ink-2">To</span>
          <Input type="date" name="to" defaultValue={f.to} className="font-mono" />
        </label>
        <div className="flex gap-2 md:col-span-1">
          <button type="submit" className={cx(btnClass("primary"), "flex-1 lg:flex-none")}>
            Filter
          </button>
          {filtered && (
            <Link href="/admin/audit" className={btnClass("ghost")}>
              Clear
            </Link>
          )}
        </div>
      </Form>

      <section className="border-rule border" aria-labelledby="audit-results">
        <div className="border-rule flex min-h-12 items-center justify-between gap-3 border-b px-4 py-2.5">
          <h2 id="audit-results" className="flex items-baseline gap-3 text-[15px] font-semibold">
            Entries{" "}
            <span className="micro text-ink-3 font-normal tabular-nums">
              {n.toLocaleString("en-IN")}
            </span>
          </h2>
          <span className="micro text-ink-3">Newest first · IST</span>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            art="reel"
            title="Nothing on the reel."
            body={
              filtered
                ? "No changes match these filters."
                : "Changes made in the admin show up here."
            }
          />
        ) : (
          <ol className="divide-rule divide-y">
            {rows.map(({ a: e, name }) => {
              const href = e.entityId && ENTITY_HREF[e.entity]?.(e.entityId);
              const hasDiff = e.before != null || e.after != null;
              return (
                <li
                  key={e.id}
                  className="grid gap-x-6 gap-y-1 px-4 py-3 md:grid-cols-[120px_200px_minmax(0,1fr)]"
                >
                  <span className="text-ink-3 font-mono text-[12px] tabular-nums md:pt-0.5">
                    {whenShort(e.createdAt)}
                  </span>
                  <span className="min-w-0 text-[14px]">
                    <span className="font-medium">
                      {name ?? (e.actorRole === "system" ? "System" : "Removed user")}
                    </span>
                    <span className="micro text-ink-3 ml-2">
                      {ROLE_LABEL[e.actorRole ?? ""] ?? e.actorRole}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-baseline gap-x-3 text-[14px]">
                      <span className="font-mono text-[13px]">{e.action}</span>
                      {e.entityId &&
                        (href ? (
                          <Link
                            href={href}
                            className="text-ink-3 decoration-rule-strong hover:text-ink hover:decoration-ink truncate font-mono text-[12px] underline underline-offset-4"
                          >
                            {e.entity} {short(e.entityId)}
                          </Link>
                        ) : (
                          <span className="text-ink-3 truncate font-mono text-[12px]">
                            {e.entity} {short(e.entityId)}
                          </span>
                        ))}
                    </p>
                    {hasDiff && <AuditDiff before={e.before} after={e.after} />}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {pages > 1 && (
          <nav
            aria-label="Pages"
            className="border-rule flex items-center justify-between gap-3 border-t px-4 py-3"
          >
            <span className="micro text-ink-3 tabular-nums">
              Page {f.page} of {pages}
            </span>
            <div className="flex gap-2">
              {f.page > 1 && (
                <BtnLink size="sm" href={qs(f.page - 1)}>
                  Newer
                </BtnLink>
              )}
              {f.page < pages && (
                <BtnLink size="sm" href={qs(f.page + 1)}>
                  Older
                </BtnLink>
              )}
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}
