import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

// Home-screen icon: same "E!" mark, full-bleed square (iOS rounds the corners itself).
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

const luckiestGuy = await readFile(join(process.cwd(), "src/app/fonts/LuckiestGuy-Regular.ttf"));

export default function AppleIcon() {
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
          color: "#FFD000",
          fontFamily: "Luckiest Guy",
          fontSize: 130,
          lineHeight: 1,
          paddingTop: 10,
        }}
      >
        E!
      </div>
    ),
    { ...size, fonts: [{ name: "Luckiest Guy", data: luckiestGuy, style: "normal", weight: 400 }] },
  );
}
