import type { Metadata } from "next";
import { headers } from "next/headers";
import { Suspense } from "react";
import { EmbedSettings } from "@/components/admin/embed-settings";
import { Denied, PageHeader, Skeleton } from "@/components/admin/ui";
import { pageStaffWith } from "@/lib/admin/guard";
import { EMBED_KEY, type EmbedSettings as Saved } from "@/lib/embed";
import { getSetting } from "@/lib/settings";
import { can } from "@/lib/staff";

export const metadata: Metadata = { title: "Website widget" };

export default function EmbedPage() {
  return (
    <>
      <PageHeader
        eyebrow="Site"
        title="Website widget"
        description="Put Maxi on another website, like a mall's or a partner's, with one line of code. Bookings, seats and payments still run on Max Cinema."
      />
      <Suspense fallback={<Skeleton className="mt-8 h-[420px]" />}>
        <Content />
      </Suspense>
    </>
  );
}

async function Content() {
  const { staff, allowed } = await pageStaffWith("analytics.read");
  if (!allowed) return <Denied what="the website widget" />;
  const [saved, h] = await Promise.all([getSetting<Saved>(EMBED_KEY, { origins: [] }), headers()]);
  const host = h.get("host") ?? "maxcinema.in";
  const appUrl = `${/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https"}://${host}`;
  return (
    <EmbedSettings
      origins={saved.origins}
      appUrl={appUrl}
      canWrite={can(staff.role, "brand.write")}
    />
  );
}
