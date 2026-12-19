"use client";
import { sendReportNow } from "@/app/admin/(panel)/security/actions";
import { Btn } from "./ui";
import { useAction } from "./use-action";

export function SendReportButton({ day }: { day: string }) {
  const { run, pending } = useAction();
  return (
    <Btn
      variant="primary"
      className="mt-5 w-full"
      disabled={pending}
      onClick={() =>
        run(() => sendReportNow(day), { success: "Report sent to everyone on the report list." })
      }
    >
      {pending ? "Sending…" : "Send this report now"}
    </Btn>
  );
}
