/** Message templates (shared by the server and the compose dialog). Variables are filled per person. */
export type Channel = "email" | "sms";

export interface Template {
  id: string;
  label: string;
  rules: string[]; // reach-out rules this template is meant for ("*" = any)
  subject: string;
  email: string;
  sms: string;
}

export const TEMPLATES: Template[] = [
  {
    id: "invite-skills",
    label: "Invite to a skill course",
    rules: ["R-SCH-SKL", "R-SCH-DROP", "R-HLP-ENQ", "R-SKL-DROP"],
    subject: "{{first_name}}, a free job-linked course near you",
    email:
      "Dear {{first_name}},\n\nNirmaan's skill centre has a free {{course}} course starting {{batch_start}} at {{centre}}. It takes 2–4 months and ends with placement support.\n\nReply to this email or call {{helpline}} to reserve a seat. Please keep your Nirmaan ID handy: {{n1}}.\n\nRegards,\n{{sender}}\nThe Nirmaan Organization",
    sms: "Nirmaan: {{first_name}}, free {{course}} course starting {{batch_start}} at {{centre}}, with job support. Call {{helpline}} to join. ID {{n1}}",
  },
  {
    id: "invite-wit",
    label: "Invite to Women in Tech",
    rules: ["R-GRAD-WIT"],
    subject: "Women in Tech: free certification and placement, next batch {{batch_start}}",
    email:
      "Dear {{first_name}},\n\nAs a recent graduate you can join Nirmaan's Women in Tech program: free training in {{course}}, certification, and placement support with our hiring partners. The next batch starts {{batch_start}} at {{centre}}.\n\nRegister on shiksha.nirmaan.org with your Nirmaan ID {{n1}}, or reply to this email.\n\nRegards,\n{{sender}}",
    sms: "Nirmaan Women in Tech: free {{course}} training + placement, batch from {{batch_start}}. Register at shiksha.nirmaan.org, ID {{n1}}",
  },
  {
    id: "invite-hiring",
    label: "Register for Impact Hiring",
    rules: ["R-CERT-HIR", "R-GRAD-HIR"],
    subject: "{{first_name}}, register for Nirmaan job placement",
    email:
      "Dear {{first_name}},\n\nCongratulations on finishing your course. Nirmaan's Impact Hiring team can now help you get placed with our partner employers.\n\nRegister at impacthiring.nirmaan.org with your Nirmaan ID {{n1}} (no need to fill your details again), or reply to this email.\n\nRegards,\n{{sender}}",
    sms: "Nirmaan: {{first_name}}, register for free job placement at impacthiring.nirmaan.org using ID {{n1}}. Your details are already with us.",
  },
  {
    id: "support-check-in",
    label: "Check in / offer help",
    rules: ["R-HIR-LEFT", "R-HIR-WAIT", "R-SKL-DROP"],
    subject: "Checking in, {{first_name}}",
    email:
      "Dear {{first_name}},\n\nWe noticed {{reason_short}}. We'd like to help: we can line up new interviews, or a short course to strengthen your profile.\n\nCould you reply with a good time to call? You can also reach us on {{helpline}}.\n\nRegards,\n{{sender}}",
    sms: "Nirmaan: Hi {{first_name}}, we'd like to help with your next job or course. Please call {{helpline}} or reply with a good time to talk.",
  },
  {
    id: "guardian-attendance",
    label: "Guardian: attendance",
    rules: ["R-SCH-ATT"],
    subject: "About {{first_name}}'s attendance",
    email:
      "Dear parent/guardian,\n\n{{first_name}}'s attendance this term has been low. The school counsellor would like to meet you to see how we can help.\n\nPlease call {{helpline}} to fix a time.\n\nRegards,\n{{sender}}, Nirmaan School Adoption Program",
    sms: "Nirmaan School Program: {{first_name}}'s attendance is low this term. The counsellor would like to meet you. Please call {{helpline}}.",
  },
  {
    id: "blank",
    label: "Write your own",
    rules: ["*"],
    subject: "",
    email: "Dear {{first_name}},\n\n\n\nRegards,\n{{sender}}",
    sms: "Nirmaan: ",
  },
];

export const VARIABLES = ["first_name", "full_name", "n1", "program", "course", "batch", "batch_start", "centre", "reason_short", "sender", "helpline"];

export function render(text: string, vars: Record<string, string | null | undefined>) {
  return text.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/g, (_m, k) => vars[k] ?? "");
}

export function templateFor(ruleId: string | null): Template {
  return TEMPLATES.find((t) => ruleId && t.rules.includes(ruleId)) ?? TEMPLATES[TEMPLATES.length - 1];
}
