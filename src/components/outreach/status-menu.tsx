"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { StatusPill } from "@/components/ui/kit";

export const OUTREACH_STATUSES = ["open", "contacted", "enrolled", "not_interested", "unreachable", "dismissed"] as const;

export function OutreachStatusMenu({ id, status }: { id: number; status: string }) {
  const [cur, setCur] = useState(status);
  const router = useRouter();
  return (
    <label className="relative inline-flex cursor-pointer items-center">
      <StatusPill status={cur} />
      <select
        aria-label="Change status"
        value={cur}
        onChange={async (e) => {
          const next = e.target.value;
          const prev = cur;
          setCur(next);
          const r = await fetch(`/api/outreach/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: next }) });
          if (!r.ok) {
            setCur(prev);
            toast.error("Could not update");
          } else router.refresh();
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {OUTREACH_STATUSES.map((s) => (
          <option key={s} value={s}>
            {s.replace("_", " ")}
          </option>
        ))}
      </select>
    </label>
  );
}
