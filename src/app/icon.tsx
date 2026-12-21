import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// Browser-tab icon: "E!" in Luckiest Guy, Bright Amber (#FFD000) on a Regal Navy (#0C316D)
// rounded square. The hex values are repeated here because an image cannot read CSS tokens.
export const size = { width: 64, height: 64 };
export const contentType = "image/png";

const luckiestGuy = await readFile(join(process.cwd(), "src/app/fonts/LuckiestGuy-Regular.ttf"));

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0C316D",
          borderRadius: 14,
          color: "#FFD000",
          fontFamily: "Luckiest Guy",
          fontSize: 48,
          lineHeight: 1,
          paddingTop: 4,
        }}
      >
        E!
      </div>
    ),
    { ...size, fonts: [{ name: "Luckiest Guy", data: luckiestGuy, style: "normal", weight: 400 }] },
  );
}
