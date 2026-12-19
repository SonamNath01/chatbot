import type { Metadata } from "next";
import { Suspense } from "react";
import { FilmForm } from "@/components/admin/film-form";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";

export const metadata: Metadata = { title: "New film" };

export default function NewFilmPage() {
  return (
    <>
      <PageHeader
        eyebrow="Programme · Films"
        title={<em>A new title</em>}
        description="Set the palette and watch the poster compose itself. It goes on the site once you schedule shows."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[640px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { allowed } = await pageStaffWith("catalog.write");
  if (!allowed) return <Denied what="new films" />;
  return <FilmForm canWrite upcoming={0} />;
}
