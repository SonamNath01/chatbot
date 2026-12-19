import { Suspense } from "react";
import { PageHeader, Skeleton } from "@/components/admin/ui";
import { Simulator } from "@/components/whatsapp-sim/simulator";
import { pageStaffWith } from "@/lib/admin/guard";
import { gatewayName } from "@/lib/booking/gateway";
import { waConfigured } from "@/lib/whatsapp/client";

export const metadata = { title: "WhatsApp simulator · Interval admin" };

export default function WhatsAppSimulatorPage() {
  return (
    <>
      <PageHeader
        eyebrow="Assistant"
        title={
          <>
            WhatsApp <em className="italic">simulator</em>
          </>
        }
        description="A test number talks to the real webhook pipeline and the same bot brain. Replies are captured here as exact Cloud API payloads, never sent to Meta."
      />
      <Suspense
        fallback={
          <div className="mt-8 grid gap-8 lg:grid-cols-[420px_1fr] lg:gap-12">
            <Skeleton className="h-[640px] w-full max-w-[420px] rounded-[38px]" />
            <Skeleton className="h-64 w-full" />
          </div>
        }
      >
        <Gate />
      </Suspense>
    </>
  );
}

async function Gate() {
  const { allowed } = await pageStaffWith("inbox");
  if (!allowed)
    return (
      <p className="text-ink-2 mt-8 max-w-md text-[15px]">
        Your role can&rsquo;t use the simulator. Ask a manager for inbox access.
      </p>
    );
  return <Simulator gateway={gatewayName()} graphLive={waConfigured()} />;
}
