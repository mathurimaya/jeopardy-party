import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actAs, actAsAnon, actAsOwner, approveEmail, createTestDb, createUser } from "../db/pglite";

const USER_1 = "00000000-0000-4000-8000-000000000001";
const USER_2 = "00000000-0000-4000-8000-000000000002";
const NOT_APPROVED = /invite-only/;

let db: PGlite;

beforeAll(async () => {
  db = await createTestDb();
}, 60_000);

beforeEach(async () => {
  await actAsOwner(db);
  await db.exec("truncate auth.users cascade; truncate approved_host_emails;");
});

describe("approved_host_emails table", () => {
  it("stores emails trimmed and lowercase", async () => {
    await approveEmail(db, "  Jane.Doe@Example.COM ");
    const result = await db.query<{ email: string }>("select email from approved_host_emails");
    expect(result.rows).toEqual([{ email: "jane.doe@example.com" }]);
  });

  it("rejects the same email again, whatever its case or spacing", async () => {
    await approveEmail(db, "jane@example.com");
    await expect(approveEmail(db, " JANE@example.com")).rejects.toThrow(/duplicate key/);
  });

  it("rejects text that is not an email", async () => {
    const tooLong = `${"a".repeat(309)}@example.com`; // 321 characters
    for (const bad of ["", "   ", "jane", "jane@", "@example.com", "jane@example", "ja ne@example.com", tooLong]) {
      await expect(approveEmail(db, bad), JSON.stringify(bad)).rejects.toThrow(/approved_host_emails_email_format/);
    }
  });

  it("accepts an email of exactly 320 characters", async () => {
    await approveEmail(db, `${"a".repeat(308)}@example.com`);
  });

  it("has row-level security on and no policies", async () => {
    const rls = await db.query<{ on: boolean }>(
      "select relrowsecurity as on from pg_class where oid = 'public.approved_host_emails'::regclass",
    );
    expect(rls.rows[0].on).toBe(true);
    const policies = await db.query("select 1 from pg_policies where tablename = 'approved_host_emails'");
    expect(policies.rows).toHaveLength(0);
  });

  it("is unreadable and unwritable for signed-out visitors and signed-in hosts", async () => {
    for (const role of ["anon", "authenticated"]) {
      const result = await db.query<{ privilege: string }>(
        `select p as privilege from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) as p
         where has_table_privilege($1, 'public.approved_host_emails', p)`,
        [role],
      );
      expect(result.rows, role).toEqual([]);
    }

    await approveEmail(db, "jane@example.com");
    await createUser(db, USER_1, "jane@example.com");
    await actAs(db, USER_1);
    await expect(db.query("select * from approved_host_emails")).rejects.toThrow(/permission denied/);
    await expect(db.query("insert into approved_host_emails (email) values ('me@example.com')")).rejects.toThrow(
      /permission denied/,
    );
    await actAsAnon(db);
    await expect(db.query("select * from approved_host_emails")).rejects.toThrow(/permission denied/);
  });

  it("lets only the server-side service role read it, and not change it", async () => {
    const result = await db.query<{ privilege: string }>(
      `select p as privilege from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) as p
       where has_table_privilege('service_role', 'public.approved_host_emails', p)`,
    );
    expect(result.rows.map((r) => r.privilege)).toEqual(["SELECT"]);
  });
});

describe("account creation guard (auth.users)", () => {
  it("creates an account for an approved email", async () => {
    await approveEmail(db, "jane@example.com");
    await createUser(db, USER_1, "jane@example.com");
    const result = await db.query("select 1 from auth.users where id = $1", [USER_1]);
    expect(result.rows).toHaveLength(1);
  });

  it("matches regardless of case or surrounding spaces", async () => {
    await approveEmail(db, "jane@example.com");
    await createUser(db, USER_1, " Jane@EXAMPLE.com ");
  });

  it("refuses an email that is not approved", async () => {
    await approveEmail(db, "jane@example.com");
    await expect(createUser(db, USER_1, "stranger@example.com")).rejects.toThrow(NOT_APPROVED);
    await actAsOwner(db);
    expect((await db.query("select 1 from auth.users")).rows).toHaveLength(0);
  });

  it("treats plus-addressed variants as different emails", async () => {
    await approveEmail(db, "jane@example.com");
    await expect(createUser(db, USER_1, "jane+party@example.com")).rejects.toThrow(NOT_APPROVED);
  });

  it("refuses an account with no email (e.g. anonymous or phone sign-in)", async () => {
    await expect(createUser(db, USER_1, null)).rejects.toThrow(NOT_APPROVED);
  });

  it("refuses even the database owner (dashboard 'Add user')", async () => {
    await expect(
      db.query("insert into auth.users (id, email) values ($1, 'stranger@example.com')", [USER_1]),
    ).rejects.toThrow(NOT_APPROVED);
  });

  it("refuses changing an account's email to one that is not approved", async () => {
    await approveEmail(db, "jane@example.com");
    await approveEmail(db, "jane.new@example.com");
    await createUser(db, USER_1, "jane@example.com");
    await db.exec("set role supabase_auth_admin");
    await expect(
      db.query("update auth.users set email = 'stranger@example.com' where id = $1", [USER_1]),
    ).rejects.toThrow(NOT_APPROVED);
    await db.query("update auth.users set email = 'jane.new@example.com' where id = $1", [USER_1]);
    await db.exec("reset role");
  });

  it("does not lock out an existing account whose email is later un-approved", async () => {
    await approveEmail(db, "jane@example.com");
    await createUser(db, USER_1, "jane@example.com");
    await db.query("delete from approved_host_emails");
    await db.exec("set role supabase_auth_admin");
    // An unrelated update (like Auth recording a sign-in) still works.
    await db.query("update auth.users set email = email where id = $1", [USER_1]);
    await db.exec("reset role");
    // But nobody new can sign up with it.
    await expect(createUser(db, USER_2, "jane@example.com")).rejects.toThrow(NOT_APPROVED);
  });

  it("cannot be called directly by API roles", async () => {
    for (const fn of ["enforce_approved_host_email", "normalize_approved_host_email"]) {
      for (const role of ["anon", "authenticated", "service_role"]) {
        const result = await db.query<{ ok: boolean }>(
          "select has_function_privilege($1, $2, 'execute') as ok",
          [role, `public.${fn}()`],
        );
        expect(result.rows[0].ok, `${role} ${fn}`).toBe(false);
      }
    }
  });
});
