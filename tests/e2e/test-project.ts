/**
 * Guard for the specs that write to a database: it refuses to run against the
 * project in .env.local, which is the real one.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const projectRef = (url: string) => new URL(url).hostname.split(".")[0];

/** The project in .env.local, which is the real one. */
function envLocalProjectRef(): string {
  const file = path.join(__dirname, "../..", ".env.local");
  // Without it there is no telling a test project from the real one.
  if (!existsSync(file)) throw new Error("No .env.local to compare against, so not running.");
  const line = /^\s*(?:export\s+)?NEXT_PUBLIC_SUPABASE_URL\s*=\s*["']?([^"'\s#]+)/m.exec(
    readFileSync(file, "utf8"),
  );
  // Refuse rather than guess when the file is there but can't be read.
  if (!line) throw new Error("Can't tell which project .env.local uses, so not running.");
  return projectRef(line[1]);
}

/**
 * Stops the run before anything is visited unless the host sign-in is for
 * E2E_SUPABASE_URL alone, and that is not the project in .env.local. A server
 * on any other project does not accept that sign-in, so nothing is created there.
 */
export function assertTestProjectOnly(statePath: string, supabaseUrl: string) {
  const ref = projectRef(supabaseUrl);
  if (ref === envLocalProjectRef()) {
    throw new Error("E2E_SUPABASE_URL is the project in .env.local. Use a separate test project.");
  }
  const { cookies = [] } = JSON.parse(readFileSync(statePath, "utf8")) as {
    cookies?: { name: string }[];
  };
  const signedInTo = new Set(
    cookies.flatMap(({ name }) => /^sb-(.+)-auth-token(?:\.\d+)?$/.exec(name)?.[1] ?? []),
  );
  if (signedInTo.size !== 1 || !signedInTo.has(ref)) {
    throw new Error("The saved host sign-in must be for the E2E_SUPABASE_URL project and no other.");
  }
}
