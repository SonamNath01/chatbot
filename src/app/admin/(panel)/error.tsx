"use client";
import { Btn, EmptyState } from "@/components/admin/ui";

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="border border-rule">
      <EmptyState art="reel" title="The reel slipped." body="This screen couldn't load. Nothing was changed. Try again, and if it keeps happening, check the server logs." action={<Btn variant="primary" onClick={reset}>Try again</Btn>} />
    </div>
  );
}
