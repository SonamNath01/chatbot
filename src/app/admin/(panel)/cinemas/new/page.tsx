import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { CinemaForm } from "@/components/admin/cinema-form";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaff } from "@/lib/admin/guard";

export const metadata: Metadata = { title: "Open a cinema" };

export default function NewCinemaPage() {
  return (
    <>
      <PageHeader
        eyebrow="Programme · Cinemas"
        title={<em>Open a new house</em>}
        description="Details first. Screens and seat plans come right after."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[560px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const staff = await pageStaff();
  if (staff.role !== "super_admin") return <Denied what="new cinemas" />;
  const cities = await db.select().from(schema.cities).orderBy(asc(schema.cities.sort));
  return (
    <div className="mt-8">
      <CinemaForm canWrite cities={cities.map((c) => ({ id: c.id, name: c.name.en }))} />
    </div>
  );
}
