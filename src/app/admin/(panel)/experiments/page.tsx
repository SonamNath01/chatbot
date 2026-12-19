import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { ExperimentList, NewExperiment } from "@/components/admin/experiments";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { compareVariants, experimentStats } from "@/lib/admin/experiments";
import { when } from "@/lib/admin/format";
import { pageStaffWith } from "@/lib/admin/guard";
import { getBaseBotSettings } from "@/lib/settings";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "A/B tests" };

export default function ExperimentsPage() {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title="A/B tests"
        description="Try two to four greetings or offers side by side. Each visitor always sees the same one, and a test wins when its visitors book more."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[480px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="A/B tests" />;
  const [rows, offers, bot] = await Promise.all([
    db.query.experiments.findMany({ orderBy: desc(schema.experiments.createdAt), limit: 20 }),
    db.query.offers.findMany({
      where: eq(schema.offers.active, true),
      columns: { id: true, code: true, title: true },
    }),
    getBaseBotSettings(),
  ]);
  const tests = await Promise.all(
    rows.map(async (x) => {
      const stats = await experimentStats(x.id);
      const cmp = compareVariants(
        x.variants.map(
          (v) => stats.find((s) => s.key === v.key) ?? { key: v.key, exposures: 0, conversions: 0 },
        ),
      );
      return {
        id: x.id,
        name: x.name,
        kind: x.kind,
        status: x.status,
        winner: x.winner,
        started: when(x.createdAt),
        ended: x.endedAt ? when(x.endedAt) : null,
        leader: cmp.leader,
        confident: cmp.confident,
        variants: x.variants.map((v) => ({
          label: v.label,
          detail:
            v.greeting?.en ?? offers.find((o) => o.id === v.offerId)?.code ?? "Offer switched off",
          ...(cmp.variants.find((s) => s.key === v.key) ?? {
            key: v.key,
            exposures: 0,
            conversions: 0,
            rate: 0,
          }),
        })),
      };
    }),
  );
  const canWrite = can(staff.role, "experiments.write");
  return (
    <div className="mt-8 flex flex-col gap-10">
      <ExperimentList tests={tests} canWrite={canWrite} />
      {canWrite && (
        <NewExperiment
          offers={offers.map((o) => ({ id: o.id, label: `${o.code} · ${o.title.en}` }))}
          greeting={bot.greeting}
          running={rows.filter((x) => x.status === "running").map((x) => x.kind)}
        />
      )}
    </div>
  );
}
