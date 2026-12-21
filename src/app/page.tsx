import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui/button";
import { APP_TAGLINE } from "@/lib/brand";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center gap-6 border-b-2 border-french-blue px-6 py-[18px] sm:px-10">
        <Logo size="host" />
        <Link href="/sign-in" className={buttonClass("secondary", "sm", "ml-auto")}>
          Host sign in
        </Link>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
        <h1>
          <Logo size="hero" />
        </h1>
        <p className="max-w-md text-lg text-text-soft sm:text-xl">{APP_TAGLINE}</p>
        <p className="rounded-full px-4 py-1 font-display text-sm tracking-[0.02em] text-text-soft shadow-[inset_0_0_0_2px_var(--french-blue)]">
          Coming soon
        </p>
      </main>
    </div>
  );
}
