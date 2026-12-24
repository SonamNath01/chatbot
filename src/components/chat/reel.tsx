import { Aisle } from "@/components/ui/aisle";

/** Waiting: aisle lamps coming on towards the answer. */
export function ReelIndicator({ label }: { label: string }) {
  return <Aisle total={5} at={null} label={label} className="py-3" />;
}
