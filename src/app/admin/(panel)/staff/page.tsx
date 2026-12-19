import { sql } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db } from "@/db";
import { StaffManager, type StaffRow } from "@/components/admin/staff-manager";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { getAgentLanguages } from "@/lib/settings";

export const metadata: Metadata = { title: "Staff" };

export default function StaffPage() {
  return (
    <>
      <PageHeader
        eyebrow="Team"
        title="Staff"
        description="Who can open the back of house, what they can touch, and which cinema they belong to."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-96" />}>
        <Roster />
      </Suspense>
    </>
  );
}

async function Roster() {
  const { staff, allowed } = await pageStaffWith("staff.write");
  if (!allowed) return <Denied what="staff management" />;
  const [rows, cinemas, langs] = await Promise.all([
    db.execute(sql`
      select s.user_id as "userId", s.display_name as name, u.email, s.role, s.cinema_id as "cinemaId", c.short_code as "cinemaCode",
        s.active, s.created_at as "createdAt", (select max(se.updated_at) from session se where se.user_id = s.user_id) as "lastSeen",
        (t.enabled_at is not null) as "twoStep"
      from staff s join "user" u on u.id = s.user_id left join cinemas c on c.id = s.cinema_id
      left join staff_two_step t on t.user_id = s.user_id
      order by s.active desc, array_position(array['super_admin','manager','box_office','analyst']::staff_role[], s.role), s.display_name`) as unknown as Promise<
      Omit<StaffRow, "languages">[]
    >,
    db.query.cinemas.findMany({
      columns: { id: true, name: true, shortCode: true },
      orderBy: (c, { asc }) => asc(c.name),
    }),
    getAgentLanguages(),
  ]);
  return (
    <StaffManager
      rows={rows.map((r) => ({
        ...r,
        createdAt: new Date(r.createdAt).toISOString(),
        lastSeen: r.lastSeen ? new Date(r.lastSeen).toISOString() : null,
        languages: langs[r.userId] ?? [],
      }))}
      cinemas={cinemas}
      selfId={staff.userId}
    />
  );
}
