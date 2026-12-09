/** Reach-out rule definitions (pure data, safe to import in client components). The logic is in outreach.ts. */
import type { ProgramCode } from "./programs";

export interface RuleDef {
  id: string;
  kind: "next_step" | "support";
  owner: ProgramCode;
  target: ProgramCode | null;
  title: string;
  description: string;
}

export const RULES: RuleDef[] = [
  { id: "R-SCH-SKL", kind: "next_step", owner: "SKILLS", target: "SKILLS", title: "School leaver → skilling", description: "Passed Class 10 in an adopted school, 17+ now, not in any course or job programme." },
  { id: "R-SCH-DROP", kind: "next_step", owner: "SKILLS", target: "SKILLS", title: "School dropout → vocational course", description: "Left an adopted school before Class 10, now 16+, never joined a course." },
  { id: "R-GRAD-WIT", kind: "next_step", owner: "WIT", target: "WIT", title: "Woman graduate → Women in Tech", description: "Female graduate or final-year student (last 3 years), 27 or younger, not in Women in Tech." },
  { id: "R-GRAD-HIR", kind: "next_step", owner: "HIRING", target: "HIRING", title: "Recent graduate → Impact Hiring", description: "Graduated in the last 2 years, not in Impact Hiring and not in a running course." },
  { id: "R-CERT-HIR", kind: "next_step", owner: "HIRING", target: "HIRING", title: "Certified → Impact Hiring", description: "Finished a Nirmaan course with a certificate but never registered for placement." },
  { id: "R-HLP-ENQ", kind: "next_step", owner: "SKILLS", target: "SKILLS", title: "Helpline enquiry → enrol", description: "Asked the Vidya Helpline about courses or jobs in the last year, not enrolled anywhere." },
  { id: "R-HIR-LEFT", kind: "support", owner: "HIRING", target: "HIRING", title: "Left job early → re-placement", description: "Left the job before the 3, 6 or 12-month check. Offer re-placement or re-skilling." },
  { id: "R-HIR-WAIT", kind: "support", owner: "HIRING", target: null, title: "Job seeker waiting → follow up", description: "Registered for placement over 60 days ago and still not placed." },
  { id: "R-SKL-DROP", kind: "support", owner: "SKILLS", target: "SKILLS", title: "Dropped out of a course → follow up", description: "Dropped out of a skilling or Women in Tech course in the last 18 months and has not re-enrolled." },
  { id: "R-SCH-ATT", kind: "support", owner: "SCHOOL", target: null, title: "Falling attendance → counsellor", description: "Currently studying in an adopted school with attendance under 60%." },
];
export const RULE_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));
