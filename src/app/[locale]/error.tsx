"use client";
import { useEffect } from "react";
import { Snapped } from "@/components/site/states";
import { reportClientError } from "@/components/site/telemetry";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportClientError(error), [error]);
  return <Snapped retry={retry} />;
}
