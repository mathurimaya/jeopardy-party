import { Logo } from "@/components/logo";
export type JoinInfo = {
  url: string;
  code: string;
  /** Drawn by the QR library as shapes only: no text from anyone ends up in it. */
  qr: string;
};

/**
 * Name-grid tiers: 2 columns up to 8 players, 3 up to 16, 4 beyond, with the
 * cards shrinking so 25 names fit at 1920x1080 and 1280x720 without scrolling.
 * Sizes are vw (mockup px / 19.2), so they scale with the screen.
 */
function gridTier(count: number) {
  if (count <= 8) {
    return { cols: "grid-cols-2", gap: "gap-[0.8333vw]", card: "px-[1.25vw] py-[1.3542vw] text-[2.0833vw]" };
  }
  if (count <= 16) {
    return { cols: "grid-cols-3", gap: "gap-[0.7vw]", card: "px-[1vw] py-[0.9vw] text-[1.7vw]" };
  }
  return { cols: "grid-cols-4", gap: "gap-[0.6vw]", card: "px-[0.8vw] py-[0.6vw] text-[1.4vw]" };
}

/** "eureka.example/join": the address to type, as in the mockup. The code is shown below it. */
function shortUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return url;
  }
}

/** The QR, the address to type and the code, shared by the lobby and the mid-game overlay. */
export function JoinDetails({ join, width }: { join: JoinInfo; width: string }) {
  return (
    <section className={`flex ${width} flex-col items-center gap-[0.9375vw]`}>
      <div
        role="img"
        aria-label={`QR code to join at ${join.url}`}
        className="w-full overflow-hidden rounded-tile bg-white p-[0.52vw] [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
        dangerouslySetInnerHTML={{ __html: join.qr }}
      />
      <p className="max-w-full text-center text-[1.5625vw] break-all text-text-soft">{shortUrl(join.url)}</p>
      <p className="flex items-baseline gap-[1.04vw] text-[1.6667vw]">
        Code{" "}
        <strong className="number-shadow font-display text-[6.25vw] leading-none font-normal tracking-[0.12em] text-golden-orange">
          {join.code}
        </strong>
      </p>
    </section>
  );
}

/** The TV lobby. Player names are null until the first live view arrives. */
export function DisplayLobby({
  title,
  join,
  players,
}: {
  title: string;
  join: JoinInfo;
  players: readonly { id: string; name: string }[] | null;
}) {
  const tier = gridTier(players?.length ?? 0);
  return (
    <div className="flex w-full flex-col items-center gap-[1.6vw]">
      <Logo size="tv-lobby" />
      <h1 className="max-w-[90vw] text-center text-[1.875vw] leading-tight text-text-soft [overflow-wrap:anywhere]">
        {title}
      </h1>
      <div className="grid w-full grid-cols-[auto_1fr] items-start gap-[3.75vw]">
        <JoinDetails join={join} width="w-[22.9167vw]" />
        <section aria-live="polite" className="flex min-w-0 flex-col items-start gap-[1.4583vw]">
          <h2 className="inline-flex items-center rounded-full bg-berry-lipstick px-[2.0833vw] py-[0.8333vw] font-display text-[2.5vw] leading-none font-normal tracking-[0.02em] text-white">
            {players ? `Players (${players.length})` : "Connecting…"}
          </h2>
          {players?.length === 0 && <p className="text-[1.6667vw] text-text-soft">Scan the code to join.</p>}
          <ul className={`grid w-full ${tier.cols} ${tier.gap}`}>
            {players?.map((player) => (
              <li
                key={player.id}
                className={`min-w-0 rounded-tile bg-blue-card text-center font-display leading-[1.1] tracking-[0.02em] ${tier.card} [overflow-wrap:anywhere]`}
              >
                {player.name}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
