import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { db, schema } from "@/db";
import { Skeleton } from "@/components/admin/ui";
import { TwoStepForm } from "@/components/admin/two-step-form";
import { getStaffSecurity } from "@/lib/settings";
import { getStaffGate } from "@/lib/staff";

export const metadata: Metadata = { title: "Two-step sign-in" };

export default function TwoStepPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6 py-16">
      <div className="w-full max-w-md">
        <p className="font-display text-[22px] leading-none">Max Cinema</p>
        <Suspense fallback={<Skeleton className="mt-10 h-80 w-full" />}>
          <Content />
        </Suspense>
      </div>
    </main>
  );
}

async function Content() {
  const gate = await getStaffGate();
  if (!gate) redirect("/admin/sign-in");
  const [row, security] = await Promise.all([
    db.query.staffTwoStep.findFirst({ where: eq(schema.staffTwoStep.userId, gate.staff.userId) }),
    getStaffSecurity(),
  ]);
  const mode = gate.step === "ok" ? (row?.enabledAt ? "on" : "off") : gate.step;
  return <TwoStepForm mode={mode} email={gate.staff.email} required={security.requireTwoStep} />;
}
