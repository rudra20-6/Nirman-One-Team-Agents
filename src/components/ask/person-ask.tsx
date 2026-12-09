"use client";

import { Dialog } from "radix-ui";
import { ChatCircleText, X } from "@phosphor-icons/react";
import { btnClass } from "@/components/ui/kit";
import { AskChat } from "./ask-chat";

/** A side panel on a person's profile: ask anything about this one person, answered only from their record. */
export function PersonAsk({ n1Id, name }: { n1Id: string; name: string }) {
  const first = name.split(" ").find((w) => w.length > 1 && !w.endsWith(".")) ?? name;
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button className={btnClass("secondary")}>
          <ChatCircleText size={15} /> Ask about {first}
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/25" />
        <Dialog.Content className="fixed top-0 right-0 z-50 flex h-full w-[min(500px,100vw)] flex-col border-l border-rule bg-white shadow-lift">
          <div className="flex items-start justify-between border-b border-rule px-5 py-4">
            <div>
              <Dialog.Title className="text-[1.25rem] leading-tight">Ask about {first}</Dialog.Title>
              <Dialog.Description className="mt-0.5 text-[13px] text-muted">Answered only from {first}&apos;s record, by the local model on this machine.</Dialog.Description>
            </div>
            <Dialog.Close className="grid h-9 w-9 place-items-center rounded-full border border-rule hover:bg-paper-2" aria-label="Close">
              <X size={14} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1">
            <AskChat canSeePeople provider="" personId={n1Id} personName={first} />
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
