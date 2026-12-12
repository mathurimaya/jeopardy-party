import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// "server-only" throws outside a Next.js server build; in tests it's a no-op.
vi.mock("server-only", () => ({}));

// Fake Supabase admin client: records the email queried and returns `result`.
const queried: string[] = [];
let result: { data: unknown; error: { message: string } | null } = { data: null, error: null };
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      expect(table).toBe("approved_host_emails");
      return {
        select: () => ({
          eq: (column: string, value: string) => {
            expect(column).toBe("email");
            queried.push(value);
            return { maybeSingle: async () => result };
          },
        }),
      };
    },
  }),
}));

const { isApprovedHostEmail } = await import("@/lib/auth/allowlist");
const { normalizeEmail, isPlausibleEmail } = await import("@/lib/auth/email");

const APPROVED = new Set(["jane@example.com"]);
const fakeLookup = vi.fn(async (email: string) => APPROVED.has(email));

beforeEach(() => {
  queried.length = 0;
  result = { data: null, error: null };
  fakeLookup.mockClear();
});

afterEach(() => vi.restoreAllMocks());

describe("normalizeEmail", () => {
  it("trims and lowercases", () => {
    expect(normalizeEmail("  Jane.Doe@Example.COM \n")).toBe("jane.doe@example.com");
  });

  it("keeps plus-addressing as part of the email", () => {
    expect(normalizeEmail("Jane+Party@Example.com")).toBe("jane+party@example.com");
  });
});

describe("isPlausibleEmail", () => {
  it.each(["jane@example.com", "jane+party@mail.example.co.uk", `${"a".repeat(308)}@example.com`])("accepts %s", (email) => {
    expect(isPlausibleEmail(email)).toBe(true);
  });

  it.each(["", "jane", "jane@", "@example.com", "jane@example", "ja ne@example.com", "a@b@c.com", `${"a".repeat(309)}@example.com`])(
    "rejects %j",
    (email) => {
      expect(isPlausibleEmail(email)).toBe(false);
    },
  );
});

describe("isApprovedHostEmail", () => {
  it("approves an approved email regardless of case or surrounding whitespace", async () => {
    for (const input of ["jane@example.com", "JANE@Example.Com", "  jane@example.com  ", "\tJane@EXAMPLE.com\n"]) {
      expect(await isApprovedHostEmail(input, fakeLookup), JSON.stringify(input)).toBe(true);
    }
    expect(fakeLookup.mock.calls.every(([email]) => email === "jane@example.com")).toBe(true);
  });

  it("refuses an email that is not approved", async () => {
    expect(await isApprovedHostEmail("stranger@example.com", fakeLookup)).toBe(false);
  });

  it("treats plus-addressed variants as different emails", async () => {
    expect(await isApprovedHostEmail("jane+party@example.com", fakeLookup)).toBe(false);
  });

  it("refuses empty or malformed input without looking it up", async () => {
    for (const input of ["", "   ", "jane", "jane@example", "not an email@example.com"]) {
      expect(await isApprovedHostEmail(input, fakeLookup), JSON.stringify(input)).toBe(false);
    }
    await expect(isApprovedHostEmail(undefined as unknown as string, fakeLookup)).resolves.toBe(false);
    expect(fakeLookup).not.toHaveBeenCalled();
  });

  it("fails closed when the lookup errors", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = vi.fn(async () => {
      throw new Error("network down");
    });
    expect(await isApprovedHostEmail("jane@example.com", broken)).toBe(false);
  });

  describe("default Supabase lookup", () => {
    it("queries the normalized email and approves when a row exists", async () => {
      result = { data: { email: "jane@example.com" }, error: null };
      expect(await isApprovedHostEmail("  JANE@example.com ")).toBe(true);
      expect(queried).toEqual(["jane@example.com"]);
    });

    it("refuses when no row exists", async () => {
      expect(await isApprovedHostEmail("stranger@example.com")).toBe(false);
    });

    it("refuses when Supabase returns an error", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      result = { data: null, error: { message: "permission denied" } };
      expect(await isApprovedHostEmail("jane@example.com")).toBe(false);
    });
  });
});
