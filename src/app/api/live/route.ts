import { bus, type LiveEvent } from "@/lib/live";
import { apiStaff } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Server-Sent Events stream of live activity. Funders (viewer) get events without names or IDs. */
export async function GET(req: Request) {
  const staff = await apiStaff();
  if (staff instanceof Response) return staff;
  const redact = staff.role === "viewer";
  const enc = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (data: string) => {
        try {
          controller.enqueue(enc.encode(data));
        } catch {
          cleanup();
        }
      };
      const onEvent = (e: LiveEvent) => {
        const out = redact ? { ...e, n1Id: undefined, title: e.title.replace(/[A-Z][a-z]+ [A-Z][a-z.]+/g, "Someone") } : e;
        send(`data: ${JSON.stringify(out)}\n\n`);
      };
      bus.on("event", onEvent);
      const beat = setInterval(() => send(`: ping\n\n`), 20000);
      send(`: connected\n\n`);
      cleanup = () => {
        bus.off("event", onEvent);
        clearInterval(beat);
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
