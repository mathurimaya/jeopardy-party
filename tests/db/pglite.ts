import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const root = join(__dirname, "..", "..");
const migrationsDir = join(root, "supabase", "migrations");

/** A fresh in-memory Postgres with the Supabase stub and every migration applied. */
export async function createTestDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(readFileSync(join(__dirname, "supabase-stub.sql"), "utf8"));
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(migrationsDir, file), "utf8"));
  }
  return db;
}

/** Add an email to the host allowlist (as the database owner, like the Table Editor). */
export async function approveEmail(db: PGlite, email: string): Promise<void> {
  await db.query("insert into approved_host_emails (email) values ($1)", [email]);
}

/** Create an account the way Supabase Auth does: as supabase_auth_admin. */
export async function createUser(db: PGlite, id: string, email: string | null): Promise<void> {
  await db.exec("reset role");
  await db.exec("set role supabase_auth_admin");
  try {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  } finally {
    await db.exec("reset role");
  }
}

/** Act as a signed-in host: role `authenticated` with that user's JWT subject. */
export async function actAs(db: PGlite, userId: string): Promise<void> {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({ sub: userId, role: "authenticated" }),
  ]);
  await db.exec("set role authenticated");
}

/** Act as a signed-out visitor (players, the TV): role `anon`, no JWT subject. */
export async function actAsAnon(db: PGlite): Promise<void> {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims', '', false)");
  await db.exec("set role anon");
}

/** Back to the database owner (bypasses RLS), for setup and inspection. */
export async function actAsOwner(db: PGlite): Promise<void> {
  await db.exec("reset role");
  await db.query("select set_config('request.jwt.claims', '', false)");
}
