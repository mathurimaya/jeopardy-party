import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { qrSvg } from "@/lib/game/join-code";
import { CATALOG } from "../catalog";
import { devOnly } from "../guard";
import { PreviewScreen } from "../screens";

async function Screen({
  params,
  searchParams,
}: {
  params: Promise<{ screen: string }>;
  searchParams: Promise<{ players?: string }>;
}) {
  devOnly();
  const { screen } = await params;
  const { players } = await searchParams;
  if (!CATALOG.some((entry) => entry.id === screen)) notFound();

  const count = Math.min(25, Math.max(0, Number.parseInt(players ?? "8", 10) || 8));
  const url = "https://eureka.example/join/QX7KM";
  return (
    <>
      <PreviewScreen id={screen} ctx={{ join: { url, code: "QX7KM", qr: qrSvg(url) }, players: count }} />
      <Link
        href="/dev/preview"
        className="fixed right-2 bottom-2 z-50 rounded bg-black/60 px-2 py-1 text-xs text-white opacity-40 hover:opacity-100"
      >
        Preview index
      </Link>
    </>
  );
}

export default function PreviewScreenPage(props: {
  params: Promise<{ screen: string }>;
  searchParams: Promise<{ players?: string }>;
}) {
  devOnly();
  return (
    <Suspense fallback={<p className="p-4 text-muted">Loading…</p>}>
      <Screen {...props} />
    </Suspense>
  );
}
