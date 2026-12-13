/** A plain GET form, so it works before any script has loaded. */
export function CodeForm() {
  return (
    <form action="/join" method="get" className="space-y-4 text-left">
      <label htmlFor="code" className="block text-sm font-medium">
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
        className="w-full rounded-xl border border-muted/40 bg-white/5 px-4 py-3 text-center text-2xl font-bold uppercase tracking-[0.3em] text-foreground focus:border-accent focus:outline-none"
      />
      <button type="submit" className="w-full rounded-xl bg-accent px-4 py-3 text-lg font-semibold text-background">
        Next
      </button>
    </form>
  );
}
