import Link from "next/link";
import { CATALOG } from "./catalog";
import { devOnly } from "./guard";

export default function PreviewIndex() {
  devOnly();
  const groups = ["TV", "Phone", "Host"] as const;
  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 py-8">
      <h1 className="text-3xl font-bold">Design preview</h1>
      <p className="text-muted">
        Fixture data only, no Supabase. Development builds only; this route is a 404 in production.
      </p>
      {groups.map((group) => (
        <section key={group} className="space-y-2">
          <h2 className="text-xl font-bold text-accent">{group}</h2>
          <ul className="space-y-1">
            {CATALOG.filter((entry) => entry.group === group).map((entry) => (
              <li key={entry.id}>
                <Link href={`/dev/preview/${entry.id}`} className="underline">
                  {entry.label}
                </Link>{" "}
                <span className="text-muted">/dev/preview/{entry.id}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <p>
        <Link href="/dev/preview/tv-lobby?players=25" className="underline">
          TV lobby with 25 players
        </Link>
      </p>
    </main>
  );
}
