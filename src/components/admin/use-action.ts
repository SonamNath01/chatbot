"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/admin/guard";

/** Runs a server action, toasts the outcome, refreshes the page data and keeps field errors. */
export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [fields, setFields] = useState<Record<string, string>>({});
  const run = <T>(
    fn: () => Promise<ActionResult<T>>,
    opts: { success?: string; onOk?: (data: T | undefined) => void; refresh?: boolean } = {},
  ) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        setFields({});
        if (opts.success ?? r.message)
          toast({ title: (opts.success ?? r.message)!, tone: "success" });
        if (opts.refresh !== false) router.refresh();
        opts.onOk?.(r.data);
      } else {
        setFields(r.fields ?? {});
        toast({ title: r.error, tone: "error" });
      }
    });
  return { pending, run, fields };
}
