import { desc } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import {
  ContactsPanel,
  FraudLimitsForm,
  ThresholdsForm,
  TwoStepPolicy,
} from "@/components/admin/security-settings";
import { Badge, Denied, PageHeader, Panel, Skeleton, Table } from "@/components/admin/ui";
import { whenShort } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { getThresholds } from "@/lib/admin/ops";
import { decryptMaybe } from "@/lib/fieldcrypt";
import { getFraudLimits, getStaffSecurity } from "@/lib/settings";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Security & alerts" };

const maskPhone = (p: string | null) => (p ? `+91 ••••• ${p.slice(-5)}` : null);
const maskEmail = (e: string | null) => (e ? e.replace(/^(.).*?@/, "$1•••@") : null);

export default function SecurityPage() {
  return (
    <>
      <PageHeader
        eyebrow="Team"
        title="Security & alerts"
        description="Sign-in rules, abuse limits, who gets paged when something breaks, and the server error log."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[720px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("ops.read");
  if (!allowed) return <Denied what="security settings" />;
  const canWrite = can(staff.role, "security.write");
  const [security, limits, thresholds, contacts, alerts, errors] = await Promise.all([
    getStaffSecurity(),
    getFraudLimits(),
    getThresholds(),
    db.select().from(schema.alertContacts).orderBy(schema.alertContacts.name),
    db.select().from(schema.opsAlerts).orderBy(desc(schema.opsAlerts.createdAt)).limit(12),
    db.select().from(schema.errorLog).orderBy(desc(schema.errorLog.createdAt)).limit(30),
  ]);
  return (
    <div className="mt-8 grid gap-6 xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-6">
        <TwoStepPolicy required={security.requireTwoStep} canWrite={canWrite} />
        <FraudLimitsForm value={limits} canWrite={canWrite} />
        <ThresholdsForm value={thresholds} canWrite={canWrite} />
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        <ContactsPanel
          canWrite={canWrite}
          rows={contacts.map((c) => ({
            id: c.id,
            name: c.name,
            phone: maskPhone(decryptMaybe(c.phoneEnc)),
            email: maskEmail(decryptMaybe(c.emailEnc)),
            anomalies: c.anomalies,
            dailyReport: c.dailyReport,
            active: c.active,
          }))}
        />
        <Panel title="Recent alerts" meta="Anomalies, tests and daily reports">
          {alerts.length === 0 ? (
            <p className="text-ink-2 text-[14px]">All quiet. Nothing has crossed an alert level.</p>
          ) : (
            <ul className="divide-rule flex flex-col divide-y">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-medium">{a.title}</span>
                    <span className="text-ink-3 font-mono text-[12px] tabular-nums">
                      {whenShort(a.createdAt)}
                    </span>
                  </div>
                  <p className="text-ink-2 text-[13px]">{a.body.split("\n")[0]}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {a.delivered.length === 0 ? (
                      <Badge tone="caution">No contacts</Badge>
                    ) : (
                      a.delivered.map((d, i) => (
                        <Badge key={i} tone={d.ok ? "neutral" : "exit"}>
                          {d.via === "log" ? "Logged" : d.via === "whatsapp" ? "WhatsApp" : "Email"}{" "}
                          {d.to}
                        </Badge>
                      ))
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Panel title="Server error log" meta="Last 30" className="xl:col-span-2">
        {errors.length === 0 ? (
          <p className="text-ink-2 text-[14px]">No server errors recorded.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <th className="w-32">When</th>
                <th className="w-36">Where</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {errors.map((e) => (
                <tr key={e.id}>
                  <td className="font-mono text-[12px] tabular-nums">{whenShort(e.createdAt)}</td>
                  <td className="text-[13px]">
                    {e.source}
                    {e.route && (
                      <span className="text-ink-3 block truncate text-[12px]">{e.route}</span>
                    )}
                  </td>
                  <td className="text-ink-2 font-mono text-[12px] break-all">{e.message}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </div>
  );
}
