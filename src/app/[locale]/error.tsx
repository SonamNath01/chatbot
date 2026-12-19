"use client";
import { Snapped } from "@/components/site/states";

export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return <Snapped retry={retry} />;
}
