import { redirect } from "next/navigation";
import { Suspense } from "react";

/*
 * The board editor now lives on the game page itself. The target is built from
 * the route param only (never a query string), so it cannot be an open redirect.
 * edit/suggest/route.ts is a separate route and keeps serving its POSTs.
 */
async function Redirect({ params }: { params: Promise<{ gameId: string }> }): Promise<never> {
  const { gameId } = await params;
  redirect(`/games/${encodeURIComponent(gameId)}`);
}

export default function EditBoardRedirect(props: { params: Promise<{ gameId: string }> }) {
  return (
    <Suspense fallback={null}>
      <Redirect params={props.params} />
    </Suspense>
  );
}
