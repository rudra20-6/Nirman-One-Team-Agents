"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowsClockwise } from "@phosphor-icons/react";
import { btnClass } from "@/components/ui/kit";

export function RecomputeButton() {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <button
      disabled={busy}
      className={btnClass("secondary")}
      onClick={async () => {
        setBusy(true);
        const r = await fetch("/api/outreach/recompute", { method: "POST" }).then((r) => r.json());
        setBusy(false);
        toast.success(`Lists refreshed: ${r.items?.toLocaleString("en-IN")} suggestions`, { description: `Took ${(r.ms / 1000).toFixed(1)}s. People who enrolled meanwhile were closed automatically.` });
        router.refresh();
      }}
    >
      <ArrowsClockwise size={14} className={busy ? "animate-spin" : ""} /> {busy ? "Refreshing…" : "Refresh lists"}
    </button>
  );
}
