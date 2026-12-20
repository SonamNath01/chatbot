import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import {
  Badge,
  BtnLink,
  Denied,
  EmptyState,
  PageHeader,
  Panel,
  Skeleton,
  Table,
  type Tone,
} from "@/components/admin/ui";
import { db, schema } from "@/db";
import { pageStaffWith } from "@/lib/admin/guard";
import { can } from "@/lib/staff";
import { AlertActions, LostActions } from "./row-actions";

export const metadata: Metadata = { title: "In-cinema help" };

const ALERT_TONE: Record<string, Tone> = {
  open: "exit",
  acknowledged: "caution",
  resolved: "neutral",
};
const LOST_TONE: Record<string, Tone> = {
  reported: "caution",
  searching: "caution",
  found: "go",
  returned: "neutral",
  closed: "neutral",
};
const KIND: Record<string, string> = {
  ac: "AC / temperature",
  sound: "Sound",
  picture: "Picture",
  usher: "Usher needed",
  other: "Other",
};
const at = (d: Date) =>
  d.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const masked = (m: string) => `${m.slice(0, 3)} ••••• ${m.slice(-3)}`;

export default function InCinemaPage() {
  return (
    <>
      <PageHeader
        eyebrow="Site"
        title="In-cinema help"
        description="Seat-side requests from ticket holders during their show, and lost-and-found cases. Box office staff see their own cinema."
        actions={<BtnLink href="/admin/in-cinema/status">Status notice</BtnLink>}
      />
      <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("checkin");
  if (!allowed) return <Denied what="in-cinema help" />;
  const scope = staff.role === "box_office" && staff.cinemaId ? staff.cinemaId : null;
  const [alerts, lost, cinemas] = await Promise.all([
    db
      .select()
      .from(schema.cinemaAlerts)
      .where(scope ? eq(schema.cinemaAlerts.cinemaId, scope) : undefined)
      .orderBy(desc(schema.cinemaAlerts.createdAt))
      .limit(60),
    db
      .select()
      .from(schema.lostItems)
      .where(scope ? eq(schema.lostItems.cinemaId, scope) : undefined)
      .orderBy(desc(schema.lostItems.updatedAt))
      .limit(60),
    db.select({ id: schema.cinemas.id, name: schema.cinemas.name }).from(schema.cinemas),
  ]);
  const name = Object.fromEntries(cinemas.map((c) => [c.id, c.name.replace(/^Max Cinema /, "")]));
  const open = alerts.filter((a) => a.status !== "resolved");
  const done = alerts.filter((a) => a.status === "resolved").slice(0, 20);
  const showPhone = can(staff.role, "bookings.manage");
  return (
    <div className="mt-8 grid gap-6">
      <Panel title="Seat-side requests" meta={`${open.length} open`}>
        {alerts.length === 0 ? (
          <EmptyState
            art="screen"
            title="No requests yet"
            body="When a guest taps Help from their seat, it shows up here."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <th>When</th>
                <th>Cinema</th>
                <th>Seat</th>
                <th>Request</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {[...open, ...done].map((a) => (
                <tr key={a.id}>
                  <td className="whitespace-nowrap tabular-nums">{at(a.createdAt)}</td>
                  <td>{name[a.cinemaId] ?? "—"}</td>
                  <td className="whitespace-nowrap">
                    {a.screen} · {a.seats}
                  </td>
                  <td>
                    <span className="font-medium">{KIND[a.kind] ?? a.kind}</span>
                    {a.note && <p className="text-ink-3 max-w-[40ch] text-[13px]">{a.note}</p>}
                  </td>
                  <td>
                    <Badge tone={ALERT_TONE[a.status]}>
                      {a.status === "acknowledged"
                        ? "On the way"
                        : a.status[0].toUpperCase() + a.status.slice(1)}
                    </Badge>
                    {a.resolvedBy && (
                      <p className="text-ink-3 mt-1 text-[12.5px]">{a.resolvedBy}</p>
                    )}
                  </td>
                  <td>{a.status !== "resolved" && <AlertActions id={a.id} status={a.status} />}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
      <Panel
        title="Lost and found"
        meta={`${lost.filter((l) => l.status !== "closed" && l.status !== "returned").length} active`}
      >
        {lost.length === 0 ? (
          <EmptyState
            art="stub"
            title="No lost-item reports"
            body="Reports from the lost-and-found page land here with a case reference."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <th>Case</th>
                <th>Item</th>
                <th>Cinema</th>
                <th>Guest</th>
                <th>Status</th>
                <th>Update</th>
              </tr>
            </thead>
            <tbody>
              {lost.map((l) => (
                <tr key={l.id}>
                  <td className="font-medium whitespace-nowrap tabular-nums">{l.ref}</td>
                  <td>
                    <span className="font-medium">{l.item}</span>
                    <p className="text-ink-3 max-w-[36ch] text-[13px]">
                      Lost {l.lostOn}
                      {l.details ? ` · ${l.details}` : ""}
                    </p>
                  </td>
                  <td>{name[l.cinemaId] ?? "—"}</td>
                  <td className="whitespace-nowrap">
                    {l.name}
                    <p className="text-ink-3 text-[13px] tabular-nums">
                      {showPhone ? l.mobile : masked(l.mobile)}
                    </p>
                  </td>
                  <td>
                    <Badge tone={LOST_TONE[l.status]}>
                      {l.status[0].toUpperCase() + l.status.slice(1)}
                    </Badge>
                    <p className="text-ink-3 mt-1 text-[12.5px]">{at(l.updatedAt)}</p>
                  </td>
                  <td>
                    <LostActions id={l.id} status={l.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
