import { PageHeader } from "@/components/admin/ui";
import { Simulator } from "@/components/whatsapp-sim/simulator";
import { pageStaffWith } from "@/lib/admin/guard";
import { gatewayName } from "@/lib/booking/gateway";
import { waConfigured } from "@/lib/whatsapp/client";

export const metadata = { title: "WhatsApp simulator · Interval admin" };

export default async function WhatsAppSimulatorPage() {
  const { allowed } = await pageStaffWith("inbox");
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
      {allowed ? (
        <Simulator gateway={gatewayName()} graphLive={waConfigured()} />
      ) : (
        <p className="text-ink-2 mt-8 max-w-md text-[15px]">
          Your role can&rsquo;t use the simulator. Ask a manager for inbox access.
        </p>
      )}
    </>
  );
}
