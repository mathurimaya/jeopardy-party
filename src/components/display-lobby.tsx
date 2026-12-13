export type JoinInfo = {
  url: string;
  code: string;
  /** Drawn by the QR library as shapes only: no text from anyone ends up in it. */
  qr: string;
};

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
  return (
    <div className="flex w-full flex-col items-center gap-[3vh]">
      <h1 className="text-[clamp(2rem,5vw,6rem)] leading-tight font-bold [overflow-wrap:anywhere]">{title}</h1>
      <div className="grid w-full items-start gap-[3vw] lg:grid-cols-[auto_1fr]">
        <section className="flex flex-col items-center gap-[1.5vh]">
          <div
            role="img"
            aria-label={`QR code to join at ${join.url}`}
            className="w-[min(28vw,45vh)] min-w-56 overflow-hidden rounded-2xl [&>svg]:block [&>svg]:h-auto [&>svg]:w-full"
            dangerouslySetInnerHTML={{ __html: join.qr }}
          />
          <p className="max-w-[35vw] min-w-56 text-[clamp(1rem,1.8vw,2.5rem)] break-all">{join.url}</p>
          <p className="text-[clamp(1.25rem,2.2vw,3rem)]">
            Code:{" "}
            <strong className="font-mono text-[clamp(2.5rem,5vw,7rem)] tracking-widest">{join.code}</strong>
          </p>
        </section>
        <section aria-live="polite" className="flex min-w-0 flex-col gap-[2vh]">
          <h2 className="text-[clamp(1.5rem,2.5vw,3.5rem)] font-bold">
            {players ? `Players (${players.length})` : "Connecting…"}
          </h2>
          {players?.length === 0 && (
            <p className="text-[clamp(1.125rem,2vw,3rem)] text-muted">Scan the code to join.</p>
          )}
          <ul className="grid grid-cols-2 gap-[1vw]">
            {players?.map((player) => (
              <li
                key={player.id}
                className="min-w-0 rounded-2xl bg-accent px-[1vw] py-[1.5vh] text-[clamp(1.25rem,2.5vw,3.5rem)] font-bold text-background [overflow-wrap:anywhere]"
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
