import {
  SquaresFour,
  UsersThree,
  Megaphone,
  ChartBar,
  UploadSimple,
  GitMerge,
  ListChecks,
  ChatCircleText,
  Tray,
  ShieldCheck,
  type Icon,
} from "@phosphor-icons/react";

export interface NavItem {
  href: string;
  label: string;
  /** short label for the top bar */
  short: string;
  icon: Icon;
  badge?: "outreach" | "review";
  roles?: string[];
}

export const NAV: NavItem[] = [
  { href: "/", label: "Overview", short: "Overview", icon: SquaresFour },
  { href: "/people", label: "People", short: "People", icon: UsersThree },
  { href: "/reach-out", label: "Reach out", short: "Reach out", icon: Megaphone, badge: "outreach" },
  { href: "/stats", label: "Stats", short: "Stats", icon: ChartBar },
  { href: "/import", label: "Bulk upload", short: "Upload", icon: UploadSimple, roles: ["admin", "manager", "steward"] },
  { href: "/review", label: "Match review", short: "Review", icon: GitMerge, badge: "review", roles: ["admin", "steward", "manager"] },
  { href: "/programs", label: "Programs & eligibility", short: "Programs", icon: ListChecks },
  { href: "/ask", label: "Ask Nirmaan", short: "Ask", icon: ChatCircleText },
  { href: "/outbox", label: "Outbox", short: "Outbox", icon: Tray, roles: ["admin", "manager", "steward"] },
  { href: "/audit", label: "Audit trail", short: "Audit", icon: ShieldCheck, roles: ["admin", "steward"] },
];
