import path from "node:path";
import { drizzle as drizzlePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import * as schema from "./schema";

/**
 * One database handle for the whole app.
 *  - DATABASE_URL set  -> real PostgreSQL (Docker, Azure Database for PostgreSQL, Azure VM)
 *  - DATABASE_URL empty -> embedded PGlite (real Postgres compiled to WASM) in ./data/pglite, zero setup.
 * Both speak the same SQL, so the app code does not care which one runs.
 */
export type DB = NodePgDatabase<typeof schema>;

type Holder = { db?: DB; ready?: Promise<void>; kind?: "pg" | "pglite"; close?: () => Promise<void> };
const g = globalThis as unknown as { __nirmaanDb?: Holder };
const holder: Holder = (g.__nirmaanDb ??= {});

const MIGRATIONS = path.join(process.cwd(), "drizzle");

function create(): Holder {
  const url = process.env.DATABASE_URL?.trim();
  if (url) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Pool, types } = require("pg") as typeof import("pg");
    types.setTypeParser(1082, (v: string) => v); // DATE stays a plain YYYY-MM-DD string (no timezone shifts)
    const pool = new Pool({ connectionString: url, max: 10 });
    const db = drizzlePg(pool, { schema });
    return {
      db,
      kind: "pg",
      close: () => pool.end(),
      ready: (async () => {
        await migratePg(db, { migrationsFolder: MIGRATIONS });
        await db.execute(sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
      })(),
    };
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { pg_trgm } = require("@electric-sql/pglite/contrib/pg_trgm") as typeof import("@electric-sql/pglite/contrib/pg_trgm");
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), "data", "pglite");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require("node:fs") as typeof import("node:fs")).mkdirSync(path.dirname(dir), { recursive: true });
  const client = new PGlite(dir, { extensions: { pg_trgm }, parsers: { 1082: (v: string) => v } });
  const db = drizzlePglite(client, { schema }) as unknown as DB;
  return {
    db,
    kind: "pglite",
    close: () => client.close(),
    ready: (async () => {
      await client.waitReady;
      await client.exec("CREATE EXTENSION IF NOT EXISTS pg_trgm");
      await migratePglite(db as never, { migrationsFolder: MIGRATIONS });
    })(),
  };
}

export async function getDb(): Promise<DB> {
  if (!holder.db) Object.assign(holder, create());
  await holder.ready;
  return holder.db!;
}

export function dbKind() {
  return holder.kind ?? (process.env.DATABASE_URL ? "pg" : "pglite");
}

export async function closeDb() {
  await holder.close?.();
  holder.db = undefined;
  holder.ready = undefined;
}

/** Run raw SQL and get rows back, on either driver. */
export async function rows<T = Record<string, unknown>>(query: ReturnType<typeof sql>): Promise<T[]> {
  const db = await getDb();
  const res = (await db.execute(query)) as unknown as { rows: T[] };
  return res.rows;
}

export { schema, sql };
