"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { GitMerge, Users } from "@phosphor-icons/react";
import { btnClass } from "@/components/ui/kit";

export function ReviewActions({ id }: { id: number }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const decide = async (decision: "merge" | "separate") => {
    setBusy(true);
    const r = await fetch(`/api/review/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision }) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) return toast.error(j.error);
    toast.success(decision === "merge" ? `Merged into ${j.into}` : "Kept as two different people");
    router.refresh();
  };
  return (
    <div className="mt-4 flex gap-2">
      <button disabled={busy} onClick={() => decide("merge")} className={btnClass("primary", "sm")}>
        <GitMerge size={13} /> Same person
      </button>
      <button disabled={busy} onClick={() => decide("separate")} className={btnClass("secondary", "sm")}>
        <Users size={13} /> Different people
      </button>
    </div>
  );
}
