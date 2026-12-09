/**
 * Staff sign-in with Better Auth (email + password, admin plugin for roles).
 * Roles: admin (leadership / M&E), manager (one program), steward (data quality), viewer (funder: aggregates only).
 * user.program scopes a manager to their program (SCHOOL | SKILLS | WIT | HIRING); null means all programs.
 */
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { getDb, schema } from "@/db/client";

async function build() {
  const db = await getDb();
  return betterAuth({
    appName: "Nirmaan One",
    secret: process.env.BETTER_AUTH_SECRET,
    baseURL: process.env.BETTER_AUTH_URL,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user: schema.user, session: schema.session, account: schema.account, verification: schema.verification },
    }),
    emailAndPassword: { enabled: true, disableSignUp: process.env.ALLOW_STAFF_SIGNUP !== "true" && process.env.NODE_ENV === "production" },
    user: { additionalFields: { program: { type: "string", required: false, input: false } } },
    session: { expiresIn: 60 * 60 * 24 * 7, cookieCache: { enabled: true, maxAge: 300 } },
    plugins: [admin({ defaultRole: "manager", adminRoles: ["admin"] }), nextCookies()],
  });
}

type Auth = Awaited<ReturnType<typeof build>>;
const g = globalThis as unknown as { __n1auth?: Promise<Auth> };

export function getAuth(): Promise<Auth> {
  return (g.__n1auth ??= build());
}

export type Role = "admin" | "manager" | "steward" | "viewer";
export interface Staff {
  id: string;
  name: string;
  email: string;
  role: Role;
  program: string | null;
}
