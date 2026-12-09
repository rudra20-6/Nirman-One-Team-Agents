import { requireStaff, canSeePII } from "@/lib/session";
import { PageHeader } from "@/components/ui/kit";
import { AskChat } from "@/components/ask/ask-chat";

export default async function AskPage() {
  const staff = await requireStaff();
  const p = (process.env.LLM_PROVIDER || "gemini").toLowerCase();
  const provider = p === "none" ? "Built-in rules only (no model)" : p === "ollama" ? `Ollama, local (${process.env.OLLAMA_MODEL || "qwen2.5:3b"})` : process.env.GEMINI_API_KEY ? `Gemini (${process.env.GEMINI_MODEL}) for group questions; local model or built-in rules for anything naming a person` : "Built-in rules (no Gemini key set; add GEMINI_API_KEY to use a model)";
  return (
    <>
      <PageHeader eyebrow="Ask Nirmaan" title="Ask in plain English" lede="Questions about the whole registry (“dropout rate by course”) or about one person (give an ID, phone or name). It answers only from what is recorded, and says clearly when it can't." />
      <AskChat canSeePeople={canSeePII(staff)} provider={provider} />
    </>
  );
}
