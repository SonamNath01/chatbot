import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { AdminShell } from "@/components/admin/shell";
import { Skeleton } from "@/components/admin/ui";
import { NAV } from "@/lib/admin/nav";
import { can, getStaff } from "@/lib/staff";

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<PanelFallback />}>
      <Panel>{children}</Panel>
    </Suspense>
  );
}

async function Panel({ children }: { children: React.ReactNode }) {
  const staff = await getStaff();
  if (!staff) redirect("/admin/sign-in");
  const cinema = staff.cinemaId ? await db.query.cinemas.findFirst({ where: eq(schema.cinemas.id, staff.cinemaId) }) : null;
  const nav = NAV.map((g) => ({ group: g.group, items: g.items.filter((i) => can(staff.role, i.permission)) })).filter((g) => g.items.length);
  return (
    <AdminShell nav={nav} staff={{ name: staff.name, role: staff.role, cinema: cinema?.name ?? null }}>
      {children}
    </AdminShell>
  );
}

function PanelFallback() {
  return (
    <div className="lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="hidden h-dvh border-r border-rule px-6 py-6 lg:block">
        <Skeleton className="h-7 w-32" />
        <div className="mt-10 flex flex-col gap-3">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="h-5 w-40" />
          ))}
        </div>
      </aside>
      <div className="px-4 py-8 md:px-8 xl:px-12">
        <Skeleton className="h-12 w-72" />
        <Skeleton className="mt-8 h-64 w-full" />
      </div>
    </div>
  );
}
