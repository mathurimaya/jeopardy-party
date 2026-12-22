import { Logo } from "@/components/logo";
import { APP_TAGLINE } from "@/lib/brand";
import { SignInForm } from "./(auth)/sign-in/sign-in-form";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <h1>
        <Logo size="hero" />
      </h1>
      <p className="mt-4 max-w-md text-lg text-text-soft sm:mt-[22px] sm:text-[1.375rem]">{APP_TAGLINE}</p>
      <div className="mt-14 flex w-full max-w-[560px] flex-col items-center sm:mt-[72px]">
        <SignInForm variant="home" />
      </div>
    </main>
  );
}
