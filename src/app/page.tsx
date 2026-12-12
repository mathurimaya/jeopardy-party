import { APP_NAME, APP_TAGLINE } from "@/lib/brand";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <h1 className="text-6xl font-extrabold tracking-tight text-accent sm:text-8xl">
        {APP_NAME}
      </h1>
      <p className="max-w-md text-lg text-muted sm:text-xl">{APP_TAGLINE}</p>
      <p className="rounded-full border border-muted/40 px-4 py-1 text-sm text-muted">
        Coming soon
      </p>
    </main>
  );
}
