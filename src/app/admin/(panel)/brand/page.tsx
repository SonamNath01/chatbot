import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandEditor } from "@/components/admin/brand-editor";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { DEFAULT_BRAND } from "@/lib/admin/site-settings";
import { getSetting } from "@/lib/settings";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Brand" };

export default function BrandPage() {
  return (
    <>
      <PageHeader
        eyebrow="Site"
        title="Brand"
        description="Colours, logo and Maxi's look on the public site. Changes go live on the next page load."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[480px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="brand settings" />;
  return (
    <BrandEditor
      value={await getSetting("brand", DEFAULT_BRAND)}
      defaults={DEFAULT_BRAND}
      canWrite={can(staff.role, "brand.write")}
    />
  );
}
