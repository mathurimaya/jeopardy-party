import { Button } from "@/components/ui/button";
import { phoneCodeInputClass } from "@/components/ui/input";

/** A plain GET form, so it works before any script has loaded. */
export function CodeForm() {
  return (
    <form action="/join" method="get" className="flex flex-col gap-5 text-left">
      <div className="flex flex-col gap-2">
        <label htmlFor="code" className="text-lg text-center">
          Game code
        </label>
        <input
          id="code"
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          maxLength={12}
          className={phoneCodeInputClass}
        />
      </div>
      <Button type="submit" size="phone" className="w-full">
        Next
      </Button>
    </form>
  );
}
