import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/db";

export type Query = { table: string; op: string; calls: unknown[][] };

/** Records each query and answers it with whatever `respond` returns. */
export function fakeClient(respond: (query: Query) => { data?: unknown; error?: unknown }) {
  const queries: Query[] = [];
  const from = (table: string) => {
    const query: Query = { table, op: "select", calls: [] };
    queries.push(query);
    const chain: object = new Proxy(
      {},
      {
        get(_target, method: string) {
          if (method === "then") {
            return (resolve: (value: unknown) => void) =>
              resolve({ data: null, error: null, ...respond(query) });
          }
          return (...args: unknown[]) => {
            if (["insert", "update", "delete"].includes(method)) query.op = method;
            query.calls.push([method, ...args]);
            return chain;
          };
        },
      },
    );
    return chain;
  };
  return { client: { from } as unknown as SupabaseClient<Database>, queries };
}
