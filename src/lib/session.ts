import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth, type Staff, type Role } from "./auth";

export async function getStaff(): Promise<Staff | null> {
  const auth = await getAuth();
  const s = await auth.api.getSession({ headers: await headers() });
  if (!s) return null;
  const u = s.user as typeof s.user & { role?: string; program?: string | null };
  return { id: u.id, name: u.name, email: u.email, role: (u.role as Role) ?? "manager", program: u.program ?? null };
}

export async function requireStaff(roles?: Role[]): Promise<Staff> {
  const s = await getStaff();
  if (!s) redirect("/login");
  if (roles && !roles.includes(s.role)) redirect("/");
  return s;
}

/** Funders (viewer role) see aggregates only, never personal details. */
export const canSeePII = (s: Staff) => s.role !== "viewer";
export const canEdit = (s: Staff) => s.role === "admin" || s.role === "manager" || s.role === "steward";
export const canSteward = (s: Staff) => s.role === "admin" || s.role === "steward";

/** For route handlers: returns the staff member or a 401 response. */
export async function apiStaff(roles?: Role[]): Promise<Staff | Response> {
  const s = await getStaff();
  if (!s) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (roles && !roles.includes(s.role)) return Response.json({ error: "Your role cannot do this" }, { status: 403 });
  return s;
}
