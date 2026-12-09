"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { LiveEvent } from "@/lib/live";

interface LiveState {
  connected: boolean;
  events: LiveEvent[];
  unseen: number;
  markSeen: () => void;
}

const Ctx = createContext<LiveState>({ connected: false, events: [], unseen: 0, markSeen: () => {} });
export const useLive = () => useContext(Ctx);

/** One EventSource per tab. New signups pop a toast; pages that show counts refresh quietly. */
export function LiveProvider({ children }: { children: ReactNode }) {
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [unseen, setUnseen] = useState(0);
  const router = useRouter();
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const es = new EventSource("/api/live");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (m) => {
      const e = JSON.parse(m.data) as LiveEvent;
      setEvents((xs) => [e, ...xs].slice(0, 40));
      setUnseen((n) => n + 1);
      if (e.kind === "signup") toast(e.title, { description: e.detail });
      // refresh server components at most once every 4s so a burst of signups doesn't thrash
      if (!refreshTimer.current)
        refreshTimer.current = setTimeout(() => {
          refreshTimer.current = null;
          router.refresh();
        }, 4000);
    };
    return () => es.close();
  }, [router]);

  return <Ctx.Provider value={{ connected, events, unseen, markSeen: () => setUnseen(0) }}>{children}</Ctx.Provider>;
}
