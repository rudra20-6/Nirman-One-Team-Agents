import { z } from "zod";

export const ASPECTS = ["summary", "status", "eligibility", "contact", "journey", "outreach", "messages", "ids"] as const;

export const QueryPlan = z.object({
  intent: z.enum(["aggregate", "person", "refuse", "clarify"]),
  source: z.enum(["enrolments", "people", "outreach"]).default("enrolments"),
  metric: z.string().default("people"),
  groupBy: z.array(z.string()).max(2).default([]),
  filters: z.array(z.object({ field: z.string(), op: z.enum(["eq", "neq", "in", "gte", "lte"]).default("eq"), value: z.string() })).max(8).default([]),
  limit: z.number().int().min(1).max(50).default(15),
  person: z.object({ query: z.string(), aspect: z.enum(ASPECTS).default("summary") }).nullable().default(null),
  reason: z.string().default(""),
});
export type QueryPlan = z.infer<typeof QueryPlan>;

/** JSON schema handed to the model so it can only answer in this shape. */
export const PLAN_JSON_SCHEMA = {
  type: "object",
  properties: {
    intent: { type: "string", enum: ["aggregate", "person", "refuse", "clarify"] },
    source: { type: "string", enum: ["enrolments", "people", "outreach"] },
    metric: { type: "string" },
    groupBy: { type: "array", items: { type: "string" }, maxItems: 2 },
    filters: {
      type: "array",
      items: {
        type: "object",
        properties: { field: { type: "string" }, op: { type: "string", enum: ["eq", "neq", "in", "gte", "lte"] }, value: { type: "string" } },
        required: ["field", "op", "value"],
      },
    },
    limit: { type: "integer" },
    person: { type: "object", nullable: true, properties: { query: { type: "string" }, aspect: { type: "string", enum: [...ASPECTS] } }, required: ["query", "aspect"] },
    reason: { type: "string" },
  },
  required: ["intent"],
} as const;
