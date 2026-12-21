import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Roboto } from "next/font/google";
import localFont from "next/font/local";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import "./globals.css";

// Body font: Roboto Medium (500) only, self-hosted by next/font at build time.
const roboto = Roboto({
  variable: "--font-roboto",
  subsets: ["latin"],
  weight: "500",
  display: "swap",
});

// Big text (headings, values, scores, labels): Anton SC, one weight.
const antonSc = localFont({
  src: "./fonts/AntonSC-Regular.ttf",
  variable: "--font-anton-sc",
  weight: "400",
  display: "swap",
});

const luckiestGuy = localFont({
  src: "./fonts/LuckiestGuy-Regular.ttf",
  variable: "--font-luckiest-guy",
  weight: "400",
  display: "swap",
});

export const metadata: Metadata = {
  title: APP_NAME,
  description: APP_TAGLINE,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" className={`${roboto.variable} ${antonSc.variable} ${luckiestGuy.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
